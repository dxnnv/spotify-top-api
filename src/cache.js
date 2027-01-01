const cache = new Map();
const inFlight = new Map();

export async function cachedJson(key, fetcher, { ttlMs, staleTtlMs = ttlMs } = {}) {
    async function refresh() {
        try {
            const value = await fetcher();
            const fetchedAt = Date.now();

            cache.set(key, {
                value,
                expiresAt: fetchedAt + ttlMs,
                staleUntil: fetchedAt + staleTtlMs
            });

            return value;
        } catch (err) {
            if (existing && now < existing.staleUntil) {
                console.warn(`Serving stale cache for ${key}:`, err.message ?? err);
                return existing.value;
            }

            throw err;
        }
    }

    const now = Date.now();

    const existing = cache.get(key);
    if (existing && now < existing.expiresAt) {
        return { value: existing.value, cache: "hit" };
    }

    const pending = inFlight.get(key);
    if (pending) {
        return { value: await pending, cache: "deduped" };
    }

    const promise = refresh.finally(() => inFlight.delete(key));
    inFlight.set(key, promise);

    return { value: await promise, cache: existing ? "refreshed" : "miss" };
}

export function clearCache() {
    cache.clear();
}
