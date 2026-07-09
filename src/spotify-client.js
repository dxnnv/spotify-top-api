import crypto from "node:crypto";
import { config } from "./config.js";
import { readTokenData, writeTokenData, clearTokenData } from "./token-store.js";

const SCOPES = ["user-top-read"];

function basicAuthHeader() {
    const raw = `${config.spotifyClientId}:${config.spotifyClientSecret}`;
    return `Basic ${Buffer.from(raw).toString("base64")}`;
}

export function buildSpotifyAuthorizeUrl() {
    const state = crypto.randomBytes(16).toString("hex");

    const params = new URLSearchParams({
        response_type: "code",
        client_id: config.spotifyClientId,
        scope: SCOPES.join(" "),
        redirect_uri: config.spotifyRedirectUri,
        state
    });

    return `https://accounts.spotify.com/authorize?${params}`;
}

export async function exchangeCodeForTokens(code) {
    const body = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: config.spotifyRedirectUri
    });

    const res = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
            Authorization: basicAuthHeader(),
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body
    });

    const json = await res.json();

    if (!res.ok) {
        throw new Error(`Spotify token exchange failed: ${res.status} ${JSON.stringify(json)}`);
    }

    const now = Date.now();

    return {
        access_token: json.access_token,
        refresh_token: json.refresh_token,
        token_type: json.token_type,
        scope: json.scope,
        expires_at: now + json.expires_in * 1000,
        authorized_at: now
    };
}

async function refreshAccessToken(refreshToken) {
    const body = new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken
    });

    const res = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
            Authorization: basicAuthHeader(),
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body
    });

    const json = await res.json();

    if (!res.ok) {
        if (json?.error === "invalid_grant") {
            await clearTokenData();
            throw new Error(`Spotify refresh token expired or revoked. Reauthorize at ${config.publicBaseUrl}/login`);
        }

        throw new Error(`Spotify refresh failed: ${res.status} ${JSON.stringify(json)}`);
    }

    return json;
}

export async function getAccessToken() {
    const current = await readTokenData();

    if (!current?.refresh_token) {
        throw new Error(`Spotify is not authorized yet. Visit ${config.publicBaseUrl}/login`);
    }

    if (current.access_token && current.expires_at && Date.now() < current.expires_at - 60_000) {
        return current.access_token;
    }

    const refreshed = await refreshAccessToken(current.refresh_token);

    const next = {
        ...current,
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token ?? current.refresh_token,
        token_type: refreshed.token_type,
        scope: refreshed.scope ?? current.scope,
        expires_at: Date.now() + refreshed.expires_in * 1000
    };

    await writeTokenData(next);

    return next.access_token;
}

export async function spotifyGet(path, query = {}) {
    const accessToken = await getAccessToken();

    const url = new URL(`https://api.spotify.com/v1${path}`);
    for (const [key, value] of Object.entries(query)) {
        url.searchParams.set(key, value);
    }

    const res = await fetch(url, {
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: "application/json"
        }
    });

    const retryAfter = res.headers.get("retry-after");
    const json = await res.json().catch(() => null);

    if (!res.ok) {
        if (res.status === 429) {
            throw new Error(`Spotify rate limited. Retry after ${retryAfter ?? "unknown"} seconds`);
        }

        throw new Error(`Spotify API failed: ${res.status} ${JSON.stringify(json)}`);
    }

    return json;
}
