# Tata 1mg Team Hub: end-to-end guide

Dec 8, 2026 · Avnish Ojha

Live, editable version: https://claude.ai/artifact/BYRRrj8dzH1LZiifJ8TtpP

## Overview

The Team Hub is one sign-in page that opens the four analytics and AI tools Tata 1mg teams use, and shows each person only the tools their role allows. It does not proxy or embed the tools: each card opens the tool in a new tab, where the tool's own sign-in still applies.

| Tool | Category | What it is for | URL |
| --- | --- | --- | --- |
| QuickSight (Dataverse) | BI & Dashboards | Governed business dashboards, KPIs, and scheduled reports | [Open](https://ap-south-1.quicksight.aws.amazon.com/sn/account/dataverse-tata1mg/start/mystuff) |
| AskWisdom | AI Data Search | Natural-language search for quick metric and data answers | [Open](https://1mg.askwisdom.ai/search) |
| Metabase Analytics | SQL & Exploration | Ad-hoc SQL queries, deep-dive exploration, and team charts | [Open](https://metabase-analytics.1mg.com/) |
| Claude AI | AI Assistant | AI workspace for SQL drafting, analysis, and documentation | [Open](https://claude.ai/new) |

Version 1 does five things:

- Gates the hub behind an email and password sign-in.
- Lets the Super Admin (avnish.ojha@1mg.com) set their own password the first time the hub is opened. No default password ships with it.
- Shows a 2x2 grid of tool cards with search and category filters. Tools outside a person's role appear locked, with a Request access button.
- Lets Admins add users, reset passwords, change roles, and deactivate or delete accounts.
- Lets the Super Admin create, rename, re-scope and delete roles.

The code comes in two forms: a single-file preview page, and a full-stack project (React frontend, Node.js backend, SQLite database) for real deployment.

## Roles and permissions

Four starter roles ship with the hub. The Super Admin can add, rename and re-scope roles. The two system roles, Super Admin and Admin, always keep their names and full tool access.

| Can do | Super Admin | Admin | Builder | Viewer | Custom role |
| --- | --- | --- | --- | --- | --- |
| Open QuickSight and AskWisdom | Yes | Yes | Yes | Yes | As configured |
| Open Metabase and Claude AI | Yes | Yes | Yes | Locked, with Request access | As configured |
| Change own password | Yes | Yes | Yes | Yes | Yes |
| Add users, reset passwords, change roles, deactivate, delete | Yes | Yes, except on the Super Admin | No | No | No |
| See team password settings | Yes | Yes, read only | No | No | No |
| Set or change the team password and auto-join | Yes | No | No | No | No |
| Create, edit and delete roles | Yes | No | No | No | No |

The service layer enforces these protection rules on every request, not only in the UI:

- The Super Admin role belongs only to avnish.ojha@1mg.com and can never be assigned to anyone else.
- Nobody can delete, deactivate, downgrade or reset the password of the Super Admin account. The Super Admin changes their own password from Change password.
- Admins cannot delete or deactivate their own account.
- System roles cannot be deleted. Their description and badge colour can change; their name and tools cannot.
- A role that still has users can be deleted only by moving those users to another role in the same step. If auto-join pointed at the deleted role, it moves to the same replacement role.
- New tools added to the catalog reach Super Admin and Admin automatically. Other roles get them only when the Super Admin ticks them under Manage roles.

## First-run setup and day-to-day use

The first time the hub opens, it shows a one-time setup screen instead of sign-in. No default password exists anywhere in the code.

### First-run setup (Super Admin, once)

1. Open the hub. On the hosted page, only the page's owner sees the setup form; anyone else sees "The hub isn't set up yet".
2. Enter and confirm your own password (at least 8 characters, with a letter and a number).
3. Keep "Create a team password" ticked, then enter and confirm the team password. It must differ from your own.
4. Keep auto-join on, with domain 1mg.com and role Viewer, if anyone with a 1mg email should be able to sign in without being added first.
5. Select Finish setup. You land on the tool grid, signed in as Super Admin.
6. Share the hub link and the team password with your team. Each person signs in with their own work email plus the team password.

On the server version, set `SETUP_TOKEN` before the server goes live if anyone else could reach it first. Setup then also asks for that code.

### How the team password works

- Everyone still has their own account, keyed by email. The team password is a shared way to prove who they are, not a shared account.
- With auto-join on, an unknown email on the allowed domain that signs in with the team password gets an account automatically, with the auto-join role. Their name comes from the email (priya.sharma@1mg.com becomes Priya Sharma).
- Anyone can switch to a personal password from Change password. After that, team password changes no longer affect them.
- When the Super Admin changes the team password, everyone still using it needs the new one. On the server version their current sessions end at once.
- The team password cannot be removed while anyone still signs in with it.

### Day-to-day tasks

| Task | Who | Where |
| --- | --- | --- |
| Add a person | Admin, Super Admin | Manage users, then Add user. Choose Team password or Personal password. A personal password is shown once to copy. |
| Change someone's role | Admin, Super Admin | Manage users: the role dropdown on their row. Takes effect on their next page load. |
| Reset a password | Admin, Super Admin | Manage users, then Reset password. Optionally make them set their own at next sign-in. |
| Remove access | Admin, Super Admin | Deactivate keeps the account; Delete removes it. Both end access straight away. |
| Change the team password or auto-join | Super Admin | Manage users: the Team password panel at the top. |
| Create or edit a role | Super Admin | Manage roles, then Add role or Edit. Tick the tools the role can open. |
| Ask for a locked tool | Anyone | Request access on the locked card lists the Admins, with a prefilled email and a Copy request button. |

## Architecture

One React UI runs on either of two backends, chosen at build time. The full-stack build talks to a Node.js server over HTTPS. The single-file build runs the same rules inside the browser.

![Architecture: one React UI, two builds, shared rules](architecture.png)

Dashed lines show where both services import the same rules from `shared/`, so access behaves identically in both builds.

A sign-in on the full-stack build runs in four steps:

1. The browser posts the email and password to `/api/auth/login` with the `X-Hub-Request` header.
2. The server checks the rate limit, finds the user (or auto-joins them when the email domain and team password match), and verifies the scrypt hash.
3. It stores a session keyed by a hash of a random token and returns the token in an HttpOnly cookie, plus the user, role and allowed tool ids.
4. The UI renders the tool grid from those tool ids. Every later request is checked again on the server against the user's current role.

## Code structure

One repository holds the backend, the frontend and the rules they share. The UI imports a single module name, `@hub-service`. The full-stack build points it at the API client; the single-file build points it at the in-browser service. Both expose the same methods, so every screen works unchanged with either.

```
tata-1mg-team-hub/
├── shared/                    Used by backend and frontend
│   ├── catalog.js             DEFAULT_TOOLS, DEFAULT_ROLES, badge colours, Super Admin email, constants
│   └── policy.js              Pure rules: password strength, role guards, Super Admin protection
├── server/                    Node.js backend, no npm dependencies
│   ├── src/index.js           Entry point: starts the HTTP server
│   ├── src/config.js          Environment variables
│   ├── src/app.js             Routes under /api, static files, CSRF check, error handling
│   ├── src/http.js            Router, JSON body parsing, cookies, security headers, rate limiter
│   ├── src/hubService.js      Business logic: setup, sign-in, users, roles, team password
│   ├── src/db.js              SQLite schema, migrations, starter-role seeding
│   ├── src/passwords.js       scrypt hashing, tokens, ids
│   └── test/api.test.js       24 end-to-end API tests (node --test)
├── web/                       React 19 + Tailwind CSS 4 frontend (Vite)
│   ├── index.html, vite.config.js
│   └── src/
│       ├── main.jsx           Full-stack entry (bundles Figtree from @fontsource)
│       ├── standalone.jsx     Single-file entry
│       ├── App.jsx            Decides setup / sign-in / home; owns open panels
│       ├── styles.css         Tailwind + Dopamine 2.0 tokens (@theme)
│       ├── assets/            tata-1mg-logo.png (official logo)
│       ├── ui/kit.jsx         Logo, icons, buttons, inputs, Modal, Drawer, Toast
│       ├── screens/           AuthScreens, HomeScreen, AccountModals, UsersDrawer, RolesDrawer
│       └── services/
│           ├── apiService.js       @hub-service for the full-stack build (fetch /api)
│           ├── browserService.js   @hub-service for the single-file build
│           └── stores.js           claude.ai artifact database and localStorage adapters
├── scripts/build-standalone.mjs    Builds dist-standalone/tata-1mg-team-hub.html
├── docs/                      This guide and the architecture diagram
├── Dockerfile, .env.example, package.json, README.md
```

To add a tool, append one entry to `DEFAULT_TOOLS` in `shared/catalog.js` (id, name, url, category, description, icon, accent colours) and rebuild. Nothing else changes.

## API reference

All endpoints live under `/api`, take and return JSON, and use the `hub_session` cookie (HttpOnly, SameSite=Strict, Secure in production). Every request other than GET must send the header `X-Hub-Request: 1`, which blocks cross-site form posts. Errors return `{ "error": "<sentence for the user>" }` with a 4xx status.

| Method and path | Who | Body or query | Returns |
| --- | --- | --- | --- |
| GET /api/health | Anyone | none | `{ ok }` |
| GET /api/setup/status | Anyone | none | `{ setupComplete, superAdminEmail, setupTokenRequired, canRunSetup }` |
| POST /api/setup | Anyone, once | `{ password, teamPassword?, autoJoin: { enabled, domain, roleId }, setupToken? }` | `{ session }` and sets the cookie |
| POST /api/auth/login | Anyone | `{ email, password }` | `{ session }`; 401 wrong details, 403 deactivated, 429 after 10 failures in 15 minutes |
| POST /api/auth/logout | Anyone | `{}` | `{ ok }` and clears the cookie |
| GET /api/auth/session | Anyone | none | `{ session }` or `{ session: null }` |
| POST /api/auth/password | Signed in | `{ currentPassword, newPassword }` | `{ ok }` |
| GET /api/roles | Signed in | none | `{ roles: [ role + userCount + toolIds ] }` |
| GET /api/admin-contacts | Signed in | none | `{ admins: [ { name, email, roleId } ] }` |
| GET /api/users | Admin, Super Admin | none | `{ users }` |
| POST /api/users | Admin, Super Admin | `{ name, email, roleId, passwordMode: "team" or "custom", password?, mustChangePassword }` | `{ user }` |
| PATCH /api/users/:id | Admin, Super Admin | `{ roleId?, active? }` | `{ user }` |
| POST /api/users/:id/password | Admin, Super Admin | `{ mode, password?, mustChangePassword }` | `{ ok }`; ends that user's sessions |
| DELETE /api/users/:id | Admin, Super Admin | none | `{ ok }` |
| GET /api/team-settings | Admin, Super Admin | none | `{ team: { hasTeamPassword, autoJoin, usersOnTeamPassword } }` |
| PUT /api/team-settings | Super Admin | `{ teamPassword?, removeTeamPassword?, autoJoin? }` | `{ team }` |
| POST /api/roles | Super Admin | `{ name, description, color, tools }` | `{ role }` |
| PATCH /api/roles/:id | Super Admin | same as POST | `{ role }` |
| DELETE /api/roles/:id | Super Admin | `?reassignTo=<roleId>` when the role has users | `{ ok }` |

A `session` is `{ user, role, toolIds }`. `user` holds id, name, email, roleId, active, mustChangePassword, usesTeamPassword, autoJoined and isSuperAdmin; it never includes a password hash. `role` holds id, name, description, color, system, allTools, tools and permissions (manageUsers, manageRoles).

## Running locally and deploying

The backend needs only Node.js 22.13 or newer; npm is used just to build the frontend.

### Run locally

```bash
npm install          # Vite, React, Tailwind (frontend build tools)
npm run dev          # API on :8080, Vite dev server on :5173 (proxies /api)
```

Open http://localhost:5173 and complete the first-run setup. Data goes to `./data/hub.sqlite`. Delete that file to start over. On Windows, run `npm run dev:server` and `npm run dev:web` in two terminals instead of `npm run dev`.

### Deploy

```bash
npm install && npm run build     # builds web/dist
npm start                        # one process serves the API and the frontend on :8080
```

Or with Docker:

```bash
docker build -t team-hub .
docker run -d -p 8080:8080 -v team-hub-data:/app/data -e SETUP_TOKEN=<one-time code> team-hub
```

Run one instance only: SQLite, the login rate limiter and sessions all live in that one process. For several instances, move to Postgres and Redis first (see the next section).

To serve it on your own domain, point a subdomain (for example hub.yourdomain.com) at the server and put HTTPS in front, with Caddy (`hub.yourdomain.com { reverse_proxy 127.0.0.1:8080 }`), a cloud load balancer, or a managed platform such as Render, Railway or Fly.io with a persistent disk mounted at `/app/data`.

### Environment variables

The server reads these from the environment, or from a `.env` file next to `package.json`.

| Variable | Default | What it does |
| --- | --- | --- |
| PORT | 8080 | Port the server listens on |
| HOST | 0.0.0.0 | Interface to bind |
| NODE_ENV | unset | `production` turns on Secure cookies and HSTS |
| DB_PATH | ./data/hub.sqlite | SQLite file; keep it on a persistent volume |
| SETUP_TOKEN | empty | One-time code the setup screen asks for |
| TRUST_PROXY | false | Read client IPs from X-Forwarded-For behind a load balancer |
| SECURE_COOKIES | on in production | Override the cookie Secure flag |

### Production checklist

- [ ] Serve over HTTPS only, behind the company load balancer or reverse proxy, ideally reachable only on the corporate network or VPN.
- [ ] Set `NODE_ENV=production` and, if behind a proxy, `TRUST_PROXY=true`.
- [ ] Set `SETUP_TOKEN` before first start, and finish setup straight away.
- [ ] Mount `DB_PATH` on a persistent volume and back it up daily (SQLite: copy the file, or run `sqlite3 hub.sqlite ".backup backup.sqlite"`).
- [ ] Run `npm test` in CI before each deploy.
- [ ] Review the `audit_log` table monthly. It records setup, sign-ins, user and role changes, and team password changes.

### The hosted single-file version

`npm run build:standalone` writes `dist-standalone/tata-1mg-team-hub.html`: the same UI with no backend. When published as a claude.ai artifact, its users, roles and settings live in the artifact's shared database, so everyone who opens the link sees the same accounts. Opened as a plain file, it keeps data in that browser only and says so in a banner.

## Security notes and how to extend

The server version is the one to rely on for access control; the hosted single-file version is a convenience. The hub only gates links: each tool keeps its own sign-in, so getting past the hub does not give access to QuickSight, Metabase or the others.

### What the server version does

- Hashes passwords with scrypt (N=32768, r=8, p=1, 16-byte salt). Hashes never leave the server.
- Keeps sessions in the database, keyed by a SHA-256 of a random 32-byte token. The browser holds the token only in an HttpOnly, SameSite=Strict cookie. Sessions last 12 hours.
- Ends a user's sessions when they are deactivated or their password is reset, and ends team-password sessions when the team password changes.
- Requires the `X-Hub-Request` header on every write, which a cross-site page cannot send.
- Locks an email for 15 minutes after 10 failed sign-ins from one IP address.
- Checks the password against a dummy hash for unknown emails, so response times don't reveal which accounts exist.
- Sends a strict Content-Security-Policy, X-Frame-Options DENY, no-referrer and HSTS in production.
- Writes an audit row for setup, sign-ins, every user and role change, and team password changes.

### Limits of the hosted single-file version

- All checks run in the viewer's browser. Anyone who can open the page can read the stored password hashes, and anyone with edit access can change records directly. Hashes use PBKDF2-SHA256 with 210,000 iterations to slow guessing, so use strong passwords.
- Only people the page is shared with on claude.ai can open it. People who must save changes, such as setting their own password, need edit access to the page; view-only viewers can sign in but cannot save.
- Sign-in state is per browser and lasts 12 hours. Deactivating someone takes effect the next time their page loads data.

### Risks of a shared team password

- Anyone who learns it and types any matching email can join as the auto-join role. Keep that role low (Viewer) and turn auto-join off once everyone has joined.
- Change the team password when someone leaves, and ask people with higher roles to set personal passwords.

### Extending it

- **Add a tool:** one entry in `shared/catalog.js`, then rebuild.
- **Change the logo:** replace `web/src/assets/tata-1mg-logo.png`, then rebuild.
- **Single sign-on:** replace the body of `login` in `server/src/hubService.js` with an OIDC callback (Google Workspace or Azure AD), keep `createSession`, and drop the password screens. Roles and the tool grid stay as they are.
- **Postgres:** keep the method names in `hubService.js` and swap the SQL calls; the schema in `db.js` maps one to one.
- **Several server instances:** move to Postgres first (sessions already live in the database, so they move with it), then move the in-memory rate limiter to Redis.
- **Express:** each route in `app.js` is one line and maps directly to `router.get(...)` in Express.
