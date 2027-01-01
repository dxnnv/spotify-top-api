function requiredEnv(name) {
    const value = process.env[name];
    if (!value) throw new Error(`Missing required env var: ${name}`);
    return value;
}

const port = Number(process.env.PORT ?? 3003);

export const config = {
    port,
    publicBaseUrl: process.env.PUBLIC_BASE_URL ?? `http://127.0.0.1:${port}`,

    spotifyClientId: requiredEnv["SPOTIFY_CLIENT_ID"],
    spotifyClientSecret: requiredEnv["SPOTIFY_CLIENT_SECRET"],
    spotifyRedirectUri: requiredEnv["SPOTIFY_REDIRECT_URI"],

    accessKey: process.env.ACCESS_KEY,
    tokenFile: process.env.TOKEN_FILE ?? ".spotify-token.json",

    cacheTtlMs: Number(process.env.CACHE_TTL_MS ?? 15 * 60 * 1000),
    staleTtlMs: Number(process.env.STALE_TTL_MS ?? 6 * 60 * 60 * 1000)
};
