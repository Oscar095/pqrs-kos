export class CacheStore {
    constructor(defaultTTL = 5 * 60 * 1000) {
        this._store = new Map();
        this._defaultTTL = defaultTTL;
    }

    get(key) {
        const entry = this._store.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expiry) {
            this._store.delete(key);
            return null;
        }
        return entry.value;
    }

    set(key, value, ttl) {
        const expiry = Date.now() + (ttl || this._defaultTTL);
        this._store.set(key, { value, expiry });
    }

    del(key) {
        this._store.delete(key);
    }

    clear() {
        this._store.clear();
    }
}
