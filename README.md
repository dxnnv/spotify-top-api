# Spotify Top API

A minimal Express service that authenticates with Spotify once, stores a refresh token locally, and exposes small read-only endpoints to be fetched by other services as plain JSON.

## Features

- Spotify Authorization Code Flow
- Stores Spotify token data locally in `.spotify-token.json`
- Refreshes Spotify access tokens automatically
- Exposes top artist and top track endpoints
- Optional `x-access-key` protection
- In-memory caching to avoid spamming Spotify API
- Stale cache fallback in case of temporarily Spotify failures

## Setup

### Prerequisites

- Node.js 18+
- npm

Install dependencies:

```bash
npm install
```

### Create a Spotify application

- Navigate to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and login to your account
- Select "Create App"
- Fill out your app information
- Under "Which API/SDKs are you planning to use?" tick "Web API"
- Add your redirect URI(s):
    - For usage in a testing environment: `http://127.0.0.1:3003/callback`
    - For usage in production: `https://spotify.example.com/callback`
- Copy your application's Client ID and Client Secret

## Environment configuration

Create a `.env` file:

```bash
cp .env.example .env
$EDITOR .env
```

```dotenv
PORT=3003
PUBLIC_BASE_URL=http://127.0.0.1:3003

SPOTIFY_CLIENT_ID=<your client ID from earlier>
SPOTIFY_CLIENT_SECRET=<your client secret from earlier>
SPOTIFY_REDIRECT_URI=<your redirect URI>

ACCESS_KEY=<a long randomized string, or leave blank>

CACHE_TTL_MS=900000
STALE_TTL_MS=21600000
```

| Variable                | Required |               Default | Description                                                                                                      |
| ----------------------- | -------: | --------------------: | ---------------------------------------------------------------------------------------------------------------- |
| `PORT`                  |       No |                `3003` | Port the Express app listens on.                                                                                 |
| `PUBLIC_BASE_URL`       |       No |                   N/A | Public base URL used in logs and auth messages.                                                                  |
| `SPOTIFY_CLIENT_ID`     |      Yes |                   N/A | Spotify application client ID.                                                                                   |
| `SPOTIFY_CLIENT_SECRET` |      Yes |                   N/A | Spotify application client secret.                                                                               |
| `SPOTIFY_REDIRECT_URI`  |      Yes |                   N/A | Redirect URI registered in the Spotify Developer Dashboard.                                                      |
| `ACCESS_KEY`            |       No |                   N/A | Optional shared secret required by the API endpoints. Authentication will not be required if this is left blank. |
| `CACHE_TTL_MS`          |       No |            15 minutes | How long cached Spotify results stay fresh.                                                                      |
| `STALE_TTL_MS`          |       No |               6 hours | How long stale cached results may be served during Spotify/API failures.                                         |
| `TOKEN_FILE`            |       No | `.spotify-token.json` | Path to the local Spotify token file.                                                                            |

## Running locally

- Start the server with `npm start`
- Open the authorization URL in your browser at http://127.0.0.1:3003/login
- Select "approve" to allow Spotify access

After successful authorization, the app will write `.spotify-token.json`. This file contains your Spotify access token and refresh token, never expose this publicly.

## API endpoints

### `GET /`

Returns basic service information.

```bash
curl http://127.0.0.1:3003/
```

### `GET /login`

Starts the Spotify authorization flow

```text
http://127.0.0.1:3003/login
```

### `GET /callback`

Spotify redirects here after authorization.

You normally should never have to call this manually.

### `GET /health`

Returns basic service health and token status.

```bash
curl -sS http://127.0.0.1:3003/health | jq
```

Example response:

```json
{
    "ok": true,
    "spotifyAuthorized": true,
    "tokenExpiresAt": "1970-01-01T13:00:00.000Z",
    "authorizedAt": "1970-01-01T12:00:00.000Z"
}
```

### `GET /api/top/artist`

Returns your top Spotify artist for the short-term range.

```bash
curl -sS \
  -H "x-access-key: your-access-key" \
  http://127.0.0.1:3003/api/top/artist | jq
```

Example response:

```json
{
    "name": "Example Artist",
    "url": "https://open.spotify.com/artist/example",
    "image": "https://i.scdn.co/image/example",
    "spotifyId": "example",
    "genres": ["indie"],
    "popularity": 80,
    "fetchedAt": "1970-01-01T12:00:00.000Z"
}
```

### `GET /api/top/track`

Returns your top Spotify track for the short-term range.

```bash
curl -sS \
  -H "x-access-key: your-access-key" \
  http://127.0.0.1:3003/api/top/track | jq
```

Example response:

```json
{
    "name": "Example Track",
    "artist": "Example Artist",
    "display": "Example Track — Example Artist",
    "url": "https://open.spotify.com/track/example",
    "image": "https://i.scdn.co/image/example",
    "spotifyId": "example",
    "popularity": 75,
    "fetchedAt": "1970-01-01T12:00:00.000Z"
}
```

## Authentication

If `ACCESS_KEY` is set, all requests to public API endpoints must include:

```http
x-access-key: your-access-key
```

Without this header, requests will return with a `403` status code and the data:

```json
{
    "error": "Unauthorized"
}
```

If you want endpoints to be public, remove `ACCESS_KEY` from `.env` and restart the server.

## Caching

The app caches Spotify results in memory.

Recommended values:

```dotenv
CACHE_TTL_MS=900000
STALE_TTL_MS=21600000
```

which equates to:

```text
Fresh cache: 15 minutes
Stale fallback: 6 hours
```

This prevents repeated requests from spamming the Spotify API.

### Cache behavior

The API also includes an `x-cache` response header:

```text
x-cache: miss
x-cache: hit
x-cache: deduped
x-cache: refreshed
```

This indicates the source of the result:

- `miss`: no cached value existed, Spotify API was called
- `hit`: fresh cached value was returned
- `deduped`: another identical request was already in flight
- `refreshed`: cached value existed but was expired, so Spotify API was called to refresh it

If Spotify fails and a stale cached value exists, the stale value is returned instead.

## Troubleshooting

### `{"error":"Unauthorized"}`

You set `ACCESS_KEY`, but your request did not include the matching header.

Use:

```bash
curl -H "x-access-key: your-access-key" \
  http://127.0.0.1:3003/api/top/artist
```

### `Spotify is not authorized yet`

Visit: `http://127.0.0.1:3003/login`, then approve the Spotify authorization flow.

### `Spotify refresh token expired or revoked`

Reauthorize by following the step above.

### Redirect URI mismatch

Make sure the `SPOTIFY_REDIRECT_URI` value in `.env` matches exactly in the Spotify Developer Dashboard. Even a trailing slash mismatch can break OAuth.
