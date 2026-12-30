import { Component, inject, signal } from '@angular/core';
import { concatMap, delay, filter, from, map, of, tap, toArray } from 'rxjs';
import { SpotifyApi } from '@spotify/web-api-ts-sdk';
import { NgxIndexedDBService } from 'ngx-indexed-db';
import { Dialog } from '@angular/cdk/dialog';
import { SkipsComponent } from './skips/skips.component';

interface Artist {
    artist: string;
    albums: Album[];
}

interface Album {
    artist: string;
    name: string;
    releaseDate: string;
}

enum Status {
    READY = 'READY',
    RUNNING = 'RUNNING',
    STOPPING = 'STOPPING',
    STOPPED = 'STOPPED',
    DONE = 'DONE'
}

@Component({
    selector: 'app-root',
    imports: [],
    templateUrl: './app.component.html',
    styleUrl: './app.component.scss'
})
export class AppComponent {
    private readonly db = inject(NgxIndexedDBService);
    private readonly dialog = inject(Dialog);
    readonly Status = Status;

    protected readonly title = signal('spotify-releases');
    public allArtists: Artist[] = [];
    public allAlbums: Album[] = [];
    public previousArtists: string[] = [];
    public after: string | undefined = undefined;
    public currentCount = signal(0);
    public totalCount = 0;
    public today = '';
    public lastRunDate = signal('');
    public status = signal(Status.READY);
    public skips = signal<string[]>([]);

    constructor() {
        this.db.getAll('release-store').subscribe((entries: any) => {
            this.allAlbums = entries.map((entry: { albums: any }) => entry.albums);
            this.previousArtists = entries.map((entry: { artist: any }) => entry.artist);
            this.currentCount.set(this.previousArtists.length);
            this.allAlbums = this.allAlbums.flat();
            this.allAlbums.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
        });
        this.db.getByID('settings', 1).subscribe((entry: any) => {
            this.totalCount = entry?.totalCount;
            this.lastRunDate.set(entry?.date);
            this.skips.set(entry?.skips ? entry?.skips : []);
        });
    }

    private loadArtists(sdk: SpotifyApi): void {
        let currentArtist = '';
        from(sdk.currentUser.followedArtists(this.after, 50))
            .pipe(
                map((followedArtists) => {
                    this.totalCount = followedArtists.artists.total;
                    if (followedArtists.artists.next) {
                        const nextLink = followedArtists.artists.next;
                        const afterRegex = new RegExp(`&after=(.*)&locale=`);
                        const afterMatch = nextLink.match(afterRegex);
                        this.after = afterMatch && this.after !== afterMatch[1] ? afterMatch[1] : undefined;
                    } else {
                        this.after = undefined;
                    }
                    return followedArtists.artists.items;
                }),
                concatMap((artists) => from(artists).pipe(delay(1000))),
                filter((artist) => !this.previousArtists.includes(artist.name)),
                concatMap((artist) => {
                    currentArtist = artist.name;
                    if (this.status() === Status.STOPPING) {
                        return of();
                    } else {
                        this.currentCount.update((value) => value + 1);
                        if (this.skips().includes(artist.name)) {
                            this.allArtists.push({
                                artist: currentArtist,
                                albums: []
                            });
                            return of();
                        } else {
                            return from(sdk.artists.albums(artist.id)).pipe(delay(1000));
                        }
                    }
                }),
                tap((artistAlbums) => {
                    const albums = artistAlbums.items.filter((albums: { album_type: string }) => albums.album_type === 'album');

                    if (albums.length) {
                        let oneArtistAlbums: Album[] = [];
                        albums.forEach((album: { release_date: string | number | Date; artists: { name: any }[]; name: any }) => {
                            const releaseDate = new Date(album.release_date);

                            const oneAlbum = {
                                artist: currentArtist,
                                name: album.name,
                                releaseDate: releaseDate.toLocaleDateString('en-CA', {
                                    year: 'numeric',
                                    month: '2-digit',
                                    day: '2-digit'
                                })
                            };
                            this.allAlbums.push(oneAlbum);
                            oneArtistAlbums.push(oneAlbum);
                        });

                        this.allArtists.push({
                            artist: currentArtist,
                            albums: oneArtistAlbums
                        });

                        this.allAlbums.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
                    } else {
                        this.allArtists.push({
                            artist: currentArtist,
                            albums: []
                        });
                    }
                }),
                toArray()
            )
            .subscribe(() => {
                if (this.after) {
                    this.loadArtists(sdk);
                } else {
                    this.db.bulkPut('release-store', this.allArtists).subscribe();
                    this.db
                        .update('settings', {
                            id: 1,
                            date: this.currentCount() === this.totalCount ? this.today : undefined,
                            totalCount: this.totalCount,
                            skips: this.skips()
                        })
                        .subscribe();
                    this.previousArtists = this.allArtists.map((entry) => entry.artist);

                    if (this.currentCount() === this.totalCount) {
                        this.status.set(Status.DONE);
                    } else {
                        this.status.set(Status.STOPPED);
                    }
                    this.after = '';
                }
            });
    }

    protected start(restart: boolean): void {
        this.status.set(Status.RUNNING);
        const redirectUri = window.location.href.includes('spotify-releases')
            ? 'https://norandiaconu.github.io/spotify-releases'
            : 'http://127.0.0.1:8080';
        const sdk = SpotifyApi.withUserAuthorization('96f8e3956a344a62b89e80e4d8c7e20d', redirectUri, [
            'user-library-read',
            'user-follow-read'
        ]);
        this.today = new Date().toLocaleDateString('en-CA');
        if (restart) {
            this.allAlbums = [];
            this.previousArtists = [];
            this.currentCount.set(0);
            this.db.clear('release-store').subscribe();
            this.db.clear('settings').subscribe();
        }
        this.loadArtists(sdk);
    }

    protected stop(): void {
        this.status.set(Status.STOPPING);
        this.after = undefined;
    }

    protected openModal(): void {
        const dialogRef = this.dialog.open<string[]>(SkipsComponent, {
            width: '350px',
            data: { skips: this.skips() },
            disableClose: false
        });

        dialogRef.closed.subscribe((result) => {
            if (result) {
                this.skips.set(result);
                this.db
                    .update('settings', {
                        id: 1,
                        date: this.currentCount() === this.totalCount ? this.today : undefined,
                        totalCount: this.totalCount,
                        skips: this.skips()
                    })
                    .subscribe();
            }
        });
    }
}
