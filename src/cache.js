const cache = new Map();
const inFlight = new Map();

export async function cachedJson(key, fetcher, { ttlMs, staleTtlMs = ttlMs } = {}) {
    const now = Date.now();
    const existing = cache.get(key);

    if (existing && now < existing.expiresAt) {
        return {
            value: existing.value,
            cache: "hit"
        };
    }

    if (inFlight.has(key)) {
        return {
            value: await inFlight.get(key),
            cache: "deduped"
        };
    }

    const promise = (async () => {
        try {
            const value = await fetcher();

            cache.set(key, {
                value,
                expiresAt: Date.now() + ttlMs,
                staleUntil: Date.now() + staleTtlMs
            });

            return value;
        } catch (err) {
            if (existing && now < existing.staleUntil) {
                console.warn(`Serving stale cache for ${key}:`, err.message ?? err);
                return existing.value;
            }

            throw err;
        } finally {
            inFlight.delete(key);
        }
    })();

    inFlight.set(key, promise);

    return {
        value: await promise,
        cache: existing ? "refreshed" : "miss"
    };
}

export function clearCache() {
    cache.clear();
}
