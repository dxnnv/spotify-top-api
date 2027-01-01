import express from "express";
import { cachedJson } from "./cache.js";
import { config } from "./config.js";
import { buildSpotifyAuthorizeUrl, exchangeCodeForTokens, spotifyGet } from "./spotify-client.js";
import { readTokenData, writeTokenData } from "./token-store.js";

export const router = express.Router();

function requireAccessKey(req, res, next) {
    if (!config.accessKey) return next();

    const provided = req.header("x-access-key");
    if (provided !== config.accessKey) {
        return res.status(401).json({ error: "Unauthorized" });
    }

    next();
}

function withCacheHeaders(res, cacheStatus) {
    res.setHeader("x-cache", cacheStatus);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=600");
}

router.get("/", requireAccessKey, (_req, res) => {
    res.type("text").send(
        [
            "spotify-top-api",
            "",
            "Setup:",
            `  ${config.publicBaseUrl}/login`,
            "",
            "Endpoints:",
            "  /api/top/artist",
            "  /api/top/track",
            "  /health"
        ].join("\n")
    );
});

router.get("/login", requireAccessKey, (_req, res) => {
    res.redirect(buildSpotifyAuthorizeUrl());
});

router.get("/callback", requireAccessKey, async (req, res) => {
    try {
        const { code, error } = req.query;

        if (error) {
            return res.status(400).send(`Spotify authorization failed: ${error}`);
        }

        if (!code || typeof code !== "string") {
            return res.status(400).send("Missing code");
        }

        const tokenData = await exchangeCodeForTokens(code);
        await writeTokenData(tokenData);

        res.type("text").send("Spotify authorized. You can close this tab.");
    } catch (err) {
        console.error(err);
        res.status(500).send(String(err.message ?? err));
    }
});

router.get("/health", async (_req, res) => {
    const tokenData = await readTokenData();

    res.json({
        ok: true,
        spotifyAuthorized: Boolean(tokenData?.refresh_token),
        tokenExpiresAt: tokenData?.expires_at ? new Date(tokenData.expires_at).toISOString() : null,
        authorizedAt: tokenData?.authorized_at ? new Date(tokenData.authorized_at).toISOString() : null
    });
});

router.get("/api/top/artist", async (_req, res) => {
    try {
        const { value, cache } = await cachedJson(
            "top-artist-short-term",
            async () => {
                const data = await spotifyGet("/me/top/artists", {
                    time_range: "short_term",
                    limit: "1"
                });

                const artist = data.items?.[0];

                if (!artist) {
                    return {
                        name: "",
                        url: "",
                        image: ""
                    };
                }

                return {
                    name: artist.name,
                    url: artist.external_urls?.spotify ?? "",
                    image: artist.images?.[0]?.url ?? "",
                    spotifyId: artist.id,
                    genres: artist.genres ?? [],
                    popularity: artist.popularity,
                    fetchedAt: new Date().toISOString()
                };
            },
            {
                ttlMs: config.cacheTtlMs,
                staleTtlMs: config.staleTtlMs
            }
        );

        withCacheHeaders(res, cache);
        res.json(value);
    } catch (err) {
        console.error(err);
        res.status(500).json({
            error: String(err.message ?? err)
        });
    }
});

router.get("/api/top/track", async (_req, res) => {
    try {
        const { value, cache } = await cachedJson(
            "top-track-short-term",
            async () => {
                const data = await spotifyGet("/me/top/tracks", {
                    time_range: "short_term",
                    limit: "1"
                });

                const track = data.items?.[0];

                if (!track) {
                    return {
                        name: "",
                        artist: "",
                        display: "",
                        url: "",
                        image: ""
                    };
                }

                const artist = track.artists?.[0]?.name ?? "";

                return {
                    name: track.name,
                    artist,
                    display: artist ? `${track.name} — ${artist}` : track.name,
                    url: track.external_urls?.spotify ?? "",
                    image: track.album?.images?.[0]?.url ?? "",
                    spotifyId: track.id,
                    popularity: track.popularity,
                    fetchedAt: new Date().toISOString()
                };
            },
            {
                ttlMs: config.cacheTtlMs,
                staleTtlMs: config.staleTtlMs
            }
        );

        withCacheHeaders(res, cache);
        res.json(value);
    } catch (err) {
        console.error(err);
        res.status(500).json({
            error: String(err.message ?? err)
        });
    }
});
