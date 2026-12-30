import { DBConfig } from 'ngx-indexed-db';

export const dbConfig: DBConfig = {
    name: 'spotify-releases',
    version: 3,
    objectStoresMeta: [
        {
            store: 'release-store',
            storeConfig: {
                keyPath: 'artist',
                autoIncrement: false
            },
            storeSchema: [
                {
                    name: 'artist',
                    keypath: 'artist',
                    options: {
                        unique: false
                    }
                }
            ]
        },
        {
            store: 'settings',
            storeConfig: {
                keyPath: 'id',
                autoIncrement: false
            },
            storeSchema: [
                {
                    name: 'date',
                    keypath: 'date',
                    options: {
                        unique: false
                    }
                },
                {
                    name: 'totalCount',
                    keypath: 'totalCount',
                    options: {
                        unique: false
                    }
                },
                {
                    name: 'skips',
                    keypath: 'skips',
                    options: {
                        unique: false
                    }
                }
            ]
        }
    ]
};
