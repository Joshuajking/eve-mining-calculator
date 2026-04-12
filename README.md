# EVE Mining Fleet Calculator

A React + TypeScript app for planning EVE Online mining fleets, comparing ore fields, and importing character skill data through ESI.

## Current Scope

- Paste survey scan output and estimate field depletion time.
- Compare ore volume, time-to-mine, and ISK metrics.
- Manage saved ship profiles and fleet profiles.
- Log in with EVE SSO and import character skills, implants, and booster effects.
- Persist app data in a local SQLite database through the bundled local API.
- Export and import profile-only data without bundling ESI auth tokens.

## Requirements

- Node.js `22.12+` on the `22.x` major.
- `npm` compatible with the selected Node version.
- `nvm` recommended for local setup on Linux/WSL.
- Docker with Compose if you want to run the container image.

This repo uses Vite `8`, Vitest `4`, and Node's built-in SQLite support on Node `22`.

## Local Development

1. Install and select the project Node version:

```bash
nvm install
nvm use
```

2. Install dependencies:

```bash
npm ci
```

3. Start the local API and Vite dev server together:

```bash
npm run dev
```

4. Open `http://localhost:5173`

The Vite dev server proxies `/api` to the local persistence API on port `5174`.

If you use `make`, the targets automatically run through `nvm use`:

```bash
make lint
make build
make test
make dev
```

## Production-Like Local Run

Build the frontend bundle:

```bash
npm run build
```

Then serve the built app plus the local SQLite-backed API:

```bash
npm run start
```

The SQLite database is created under `.data/eve-mining-calculator.sqlite` by default.

## Container Run

Build and start the container:

```bash
docker compose up --build -d
```

Open `http://localhost:5173`

Stop it with:

```bash
docker compose down
```

Container data persists in the Docker volume `eve-mining-calculator-data`.

## ESI Setup

The app reads `VITE_ESI_CLIENT_ID` from `.env.local`.

Example:

```env
VITE_ESI_CLIENT_ID=your_client_id_here
```

Create an application at EVE Developers with:

- Connection type: `Authentication & API Access`
- Callback URL for local dev: `http://localhost:5173/callback`
- Callback URL for local backend run: `http://localhost:5173/callback`
- Scopes:
  - `esi-skills.read_skills.v1`
  - `esi-clones.read_implants.v1`

The callback path is derived from `window.location.origin`, so the host and port must match the URL you actually use in the browser.

## Persistence API

The local API exposes:

- `GET /api/state`
- `PUT /api/state`
- `GET /api/export/profiles`
- `POST /api/import/profiles`

Profile export/import excludes ESI auth tokens and market cache.
