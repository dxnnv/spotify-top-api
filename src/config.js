export const config = {
    port: Number(process.env.PORT ?? 3003),
    publicBaseUrl: process.env.PUBLIC_BASE_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3003}`,

    spotifyClientId: process.env.SPOTIFY_CLIENT_ID,
    spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET,
    spotifyRedirectUri: process.env.SPOTIFY_REDIRECT_URI,

    accessKey: process.env.ACCESS_KEY,

    tokenFile: process.env.TOKEN_FILE ?? ".spotify-token.json",

    cacheTtlMs: Number(process.env.CACHE_TTL_MS ?? 15 * 60 * 1000),
    staleTtlMs: Number(process.env.STALE_TTL_MS ?? 6 * 60 * 60 * 1000)
};

for (const [key, value] of Object.entries({
    SPOTIFY_CLIENT_ID: config.spotifyClientId,
    SPOTIFY_CLIENT_SECRET: config.spotifyClientSecret,
    SPOTIFY_REDIRECT_URI: config.spotifyRedirectUri
})) {
    if (!value) throw new Error(`Missing required env var: ${key}`);
}
