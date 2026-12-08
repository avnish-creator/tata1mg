# Tata 1mg Team Hub

One sign-in page for the team's analytics and AI tools (QuickSight, AskWisdom,
Metabase, Claude AI), with role-based access managed by Admins and a Super Admin.

The full guide (roles, setup, architecture, API, deployment, security) is in
`docs/END-TO-END-GUIDE.md`, with the architecture diagram in `docs/architecture.png`.

## What's in this folder

| Path | What it is |
| --- | --- |
| `shared/` | Tools, starter roles and access rules used by both backend and frontend |
| `server/` | Node.js backend (no npm dependencies) and its API tests |
| `web/` | React + Tailwind frontend (Vite), including the logo in `web/src/assets/` |
| `scripts/build-standalone.mjs` | Builds the single-file version |
| `dist-standalone/tata-1mg-team-hub.html` | The built single-file version (same as the hosted page) |
| `docs/` | End-to-end guide and architecture diagram |
| `Dockerfile`, `.env.example` | Deployment |

## Requirements

- Node.js 22.13 or newer (the backend uses the built-in `node:sqlite` module)
- npm, only to build the frontend

## Run it locally

```bash
npm install          # frontend build tools only; the backend has no dependencies
npm run dev          # API on :8080 and the Vite dev server on :5173
```

Open http://localhost:5173. The first visit shows the one-time setup screen:
the Super Admin (avnish.ojha@1mg.com) sets their own password and, optionally,
a team password that everyone else signs in with.

## Production

```bash
npm install
npm run build        # builds web/dist
npm start            # serves the API and the built frontend on :8080
```

or with Docker:

```bash
docker build -t team-hub .
docker run -d -p 8080:8080 -v team-hub-data:/app/data -e SETUP_TOKEN=change-me team-hub
```

Put it behind HTTPS (a load balancer or reverse proxy). See `.env.example`.

## Tests

```bash
npm test             # 24 end-to-end API tests against an in-memory database
```

## Single-file version (no backend)

```bash
npm run build:standalone   # dist-standalone/tata-1mg-team-hub.html
```

The same UI with the data kept in the browser: in the claude.ai artifact's
shared database when hosted there, otherwise in this browser's localStorage.
Use the backend version for real security.

## Change the logo

Replace `web/src/assets/tata-1mg-logo.png` and rebuild.

## Add a tool

Append an entry to `DEFAULT_TOOLS` in `shared/catalog.js` and rebuild.
Super Admin and Admin get it automatically; grant it to other roles under
Manage roles.
