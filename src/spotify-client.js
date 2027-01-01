import crypto from "node:crypto";
import { config } from "./config.js";
import { clearTokenData, readTokenData, writeTokenData } from "./token-store.js";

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

async function postTokenForm(fields) {
    const res = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
            Authorization: basicAuthHeader(),
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams(fields)
    });

    return { res, json: await res.json() };
}

export async function exchangeCodeForTokens(code) {
    const { res, json } = await postTokenForm({
        grant_type: "authorization_code",
        code,
        redirect_uri: config.spotifyRedirectUri
    });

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
    const { res, json } = await postTokenForm({
        grant_type: "refresh_token",
        refresh_token: refreshToken
    });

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
    const refreshToken = current?.refresh_token;

    if (!refreshToken) {
        throw new Error(`Spotify is not authorized yet. Visit ${config.publicBaseUrl}/login`);
    }

    const accessToken = current.access_token;
    const expiresAt = current.expires_at;
    if (accessToken && expiresAt && Date.now() < expiresAt - 60_000) {
        return accessToken;
    }

    const refreshed = await refreshAccessToken(refreshToken);

    const next = {
        ...current,
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token ?? refreshToken,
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
            throw new Error(`Spotify rate limited` + (retryAfter ? `; Retry after ${retryAfter} seconds` : "") + ".");
        }

        throw new Error(`Spotify API failed (${res.status}): ${JSON.stringify(json)}`);
    }

    return json;
}
