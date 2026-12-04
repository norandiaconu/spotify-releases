import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import { concatMap, delay, from, map, tap, toArray } from 'rxjs';
import { SpotifyApi } from '@spotify/web-api-ts-sdk';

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
export class App {
    private readonly cdRef = inject(ChangeDetectorRef);
    readonly Status = Status;

    protected readonly title = signal('spotify-releases');
    public allAlbums: Album[] = [];
    public after: string | undefined = undefined;
    public currentCount = 0;
    public totalCount = 0;
    public redirectUri = 'https://norandiaconu.github.io/spotify-releases';
    public status = Status.READY;

    constructor() {
        // this.redirectUri = 'http://127.0.0.1:8080';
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
                concatMap((artist) => from(sdk.artists.albums(artist.id)).pipe(delay(1000))),
                tap((artistAlbums) => {
                    this.currentCount++;
                    const albums = artistAlbums.items.filter((albums) => albums.album_type === 'album');
                    albums.forEach((album) => {
                        const releaseDate = new Date(album.release_date);
                        this.allAlbums.push({
                            artist: album.artists[0].name,
                            name: album.name,
                            releaseDate: releaseDate.toLocaleDateString('en-CA', {
                                year: 'numeric',
                                month: '2-digit',
                                day: '2-digit'
                            })
                        });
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
                    if (this.currentCount === this.totalCount) {
                        this.status = Status.DONE;
                    } else {
                        this.status = Status.STOPPED;
                    }
                    this.after = '';
                }
            });
    }

    start(): void {
        this.status = Status.RUNNING;
        const sdk = SpotifyApi.withUserAuthorization('96f8e3956a344a62b89e80e4d8c7e20d', this.redirectUri, [
            'user-library-read',
            'user-follow-read'
        ]);
        this.loadArtists(sdk);
    }

    stop(): void {
        this.status = Status.STOPPING;
        this.after = undefined;
    }
}
