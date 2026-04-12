# EVE Mining Fleet Calculator

A React + TypeScript app for planning EVE Online mining fleets, comparing ore fields, and importing character skill data through ESI.

## Current Scope

- Paste survey scan output and estimate field depletion time.
- Compare ore volume, time-to-mine, and ISK metrics.
- Manage saved ship profiles and fleet profiles.
- Log in with EVE SSO and import character skills, implants, and booster effects.
- Run as a local dev app or as a containerized static build served by nginx.

## Requirements

- Node.js `22.12+` on the `22.x` major.
- `npm` compatible with the selected Node version.
- `nvm` recommended for local setup on Linux/WSL.
- Docker with Compose if you want to run the container image.

This repo uses Vite `8` and Vitest `4`. Node `18` is too old and will fail during `build` and `test`.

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

3. Start the dev server:

```bash
npm run dev -- --host 0.0.0.0 --port 5173
```

4. Open `http://localhost:5173`

If you use `make`, the targets automatically run through `nvm use`:

```bash
make lint
make build
make test
make dev
```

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

The container serves the production build through nginx on port `80`, mapped to host port `5173`.

## ESI Setup

The app reads `VITE_ESI_CLIENT_ID` from `.env.local`.

Example:

```env
VITE_ESI_CLIENT_ID=your_client_id_here
```

Create an application at EVE Developers with:

- Connection type: `Authentication & API Access`
- Callback URL for local dev: `http://localhost:5173/callback`
- Callback URL for container use: `http://localhost:5173/callback`
- Scopes:
  - `esi-skills.read_skills.v1`
  - `esi-clones.read_implants.v1`

The callback path is derived from `window.location.origin`, so the host and port must match the URL you actually use in the browser.

## Useful Commands

```bash
npm run lint
npm run build
npm test
make lint
make build
make test
```

## WSL Notes

- If WSL shows `docker: command not found`, enable this distro under Docker Desktop:
  `Settings -> Resources -> WSL Integration`.
- If Docker commands launched from WSL fail before connecting, Docker Desktop itself may not be running.
- If `build` or `test` fails with Vite or Vitest startup errors on Node `18`, switch this shell to Node `22` with `nvm use`.
