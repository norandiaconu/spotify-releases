import { DBConfig } from 'ngx-indexed-db';

export const dbConfig: DBConfig = {
    name: 'spotify-releases',
    version: 1,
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
        }
    ]
};
