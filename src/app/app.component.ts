import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import { concatMap, delay, filter, from, map, tap, toArray } from 'rxjs';
import { SpotifyApi } from '@spotify/web-api-ts-sdk';
import { NgxIndexedDBService } from 'ngx-indexed-db';

interface Artist {
    artist: string;
    lastLoadedDate: string;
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
    private readonly cdRef = inject(ChangeDetectorRef);
    readonly Status = Status;

    protected readonly title = signal('spotify-releases');
    public allArtists: Artist[] = [];
    public allAlbums: Album[] = [];
    public previousArtists: string[] = [];
    public after: string | undefined = undefined;
    public continueRun: string | undefined = undefined;
    public currentCount = 0;
    public totalCount = 0;
    public today = '';
    public status = Status.READY;

    constructor() {
        this.db.getAll('release-store').subscribe((entries: any) => {
            entries.forEach((entry: { albums: Album; artist: string }) => {
                this.allAlbums.push(entry.albums);
                this.previousArtists.push(entry.artist);
            });
            this.allAlbums = this.allAlbums.flat();
            this.allAlbums.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
            this.cdRef.markForCheck();
        });
    }

    loadArtists(sdk: SpotifyApi): void {
        from(sdk.currentUser.followedArtists(this.after, 3))
            .pipe(
                map((followedArtists) => {
                    if (followedArtists.artists.next) {
                        const nextLink = followedArtists.artists.next;
                        this.totalCount = followedArtists.artists.total;
                        const afterRegex = new RegExp(`&after=(.*)&locale=`);
                        const afterMatch = nextLink.match(afterRegex);
                        this.after = afterMatch && this.after !== afterMatch[1] ? afterMatch[1] : undefined;
                    }
                    return followedArtists.artists.items;
                }),
                concatMap((artists) => from(artists).pipe(delay(1000))),
                filter((artist) => !this.previousArtists.includes(artist.name)),
                concatMap((artist) => from(sdk.artists.albums(artist.id)).pipe(delay(1000))),
                tap((artistAlbums) => {
                    this.currentCount++;
                    const albums = artistAlbums.items.filter((albums) => albums.album_type === 'album');

                    let oneArtistAlbums: Album[] = [];
                    albums.forEach((album) => {
                        const releaseDate = new Date(album.release_date);

                        const oneAlbum = {
                            artist: album.artists[0].name,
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
                        artist: albums[0].artists[0].name,
                        lastLoadedDate: this.today,
                        albums: oneArtistAlbums
                    });
                }),
                toArray()
            )
            .subscribe(() => {
                this.allAlbums.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
                this.cdRef.markForCheck();
                if (this.after) {
                    this.loadArtists(sdk);
                } else {
                    this.allArtists.forEach((artist) => {
                        this.db
                            .update('release-store', {
                                artist: artist.artist,
                                date: artist.lastLoadedDate,
                                albums: artist.albums
                            })
                            .subscribe();
                        this.previousArtists.push(artist.artist);
                    });

                    if (this.currentCount === this.totalCount) {
                        this.status = Status.DONE;
                    } else {
                        this.status = Status.STOPPED;
                    }
                    this.after = '';
                }
            });
    }

    start(restart: boolean): void {
        this.status = Status.RUNNING;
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
            this.db.clear('release-store').subscribe();
        } else {
            this.after = this.continueRun;
        }
        this.loadArtists(sdk);
    }

    stop(): void {
        this.status = Status.STOPPING;
        this.continueRun = this.after;
        this.after = undefined;
    }
}
