# Knowing Eye - Frontend

React + TypeScript SPA for the Knowing Eye examination platform. Connects to the Django API for auth, exams, live monitoring, and reports.

## Stack

| Layer | Choice |
|-------|--------|
| Framework | React 18, TypeScript |
| Build | Vite 6 |
| Routing | React Router 7 |
| Data fetching | TanStack Query |
| Styling | Tailwind CSS 4, shadcn/Radix UI |
| Charts | Recharts |

## Quick start

**First time:** from the repo root, run `start-setup.cmd` (Windows) or follow [README.md](../README.md).

From the repo root, use `start-dev.cmd` (starts API + UI), or run the frontend alone:

```powershell
cd frontend
npm install
copy .env.example .env.local   # optional - defaults to http://127.0.0.1:8000/api
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). The API must be running on port 8000.

## Project structure

```text
frontend/src/
├── core/           App shell: router, API client, auth/theme providers, env
├── features/       Feature-scoped hooks and API wrappers (auth, exams, reports, …)
├── pages/          Route-level screens
└── shared/         Reusable UI (shadcn), layout, hooks (e.g. use-monitoring)
```

### Key routes

| Path | Role | Purpose |
|------|------|---------|
| `/login` | - | JWT login |
| `/examiner` | Admin | Exam management dashboard |
| `/examinee` | Student | Available / completed exams |
| `/examinee/exam/:id` | Student | Live exam + monitoring |
| `/monitoring` | Admin | Active session list |
| `/monitoring/:sessionId` | Admin | Session inspector |
| `/reports` | Admin | Analytics + CSV/PDF export |
| `/profile` | Any | Profile & password |

Legacy paths (`/dashboard`, `/student/*`) redirect to the routes above.

## API client

All HTTP calls go through `src/core/config/api.ts` (`apiClient`). JWT tokens are stored in `localStorage` and attached automatically; refresh is handled on 401. API errors from the backend envelope (`{ success, error: { code, details } }`) are normalized via `extractApiErrorMessage`.

Server state for dashboard and reports hooks uses TanStack Query via `QueryProvider`.

WebSocket monitoring URLs are built with `buildMonitoringWsUrl(sessionId)`.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite dev server (HMR) |
| `npm run build` | Production bundle → `dist/` |
| `npm run preview` | Serve production build locally |
| `npm test` | Run Vitest unit tests |
| `npm run test:watch` | Vitest in watch mode |

## Environment

| Variable | Default | Purpose |
|----------|---------|---------|
| `VITE_API_BASE_URL` | `/api` | REST base URL. Use `/api` (same-origin; Vite proxies to Django) so LAN devices work on any network. Use an absolute URL only when the API is on another host. |
| `VITE_APP_NAME` | `Knowing Eye` | Display name |
| `VITE_DEMO_MODE` | unset | Set to `true` at build time for a demo build: built-in sample data and a simulated live feed, no backend (see [Demo mode](#demo-mode)). Any other value leaves the app unchanged. |

## Staging

The `staging` branch is the deploy target for work that is not on `main` yet. Pushes and PRs to
`staging` run `.github/workflows/staging.yml`:

| Step | Gate |
|------|------|
| Lint | `biome check .`; fails only if the error count rises above the baseline of 403 (`LINT_BASELINE_ERRORS`). |
| Type check | `tsc -p tsconfig.app.json --noEmit --ignoreDeprecations 6.0`; fails only if the error count rises above the baseline of 12 (`TSC_BASELINE_ERRORS` in the workflow). Lower the number as errors are fixed. |
| Tests / build | `npm test` and `npm run build` must pass. |
| Preview | Pushes to `staging` publish a Vercel preview when the secrets below exist; otherwise the build is only uploaded as an artifact. |

Repository settings used by the workflow:

| Name | Kind | Purpose |
|------|------|---------|
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | secrets | Enable the preview deploy. |
| `STAGING_API_URL` | variable | Absolute API URL baked in as `VITE_API_BASE_URL` (the WebSocket host is derived from it). |

The preview can only talk to an API that allows its origin: add the preview URL to the backend's
`CORS_ALLOWED_ORIGINS`. The Django backend (Railway) is configured separately; see
[docs/deployment.md](../docs/deployment.md).

## Demo mode

`VITE_DEMO_MODE=true npm run build` produces a build that needs no backend, for previews and demos
(for example a hosted staging preview whose API does not allow its origin).

```powershell
$env:VITE_DEMO_MODE = "true"; npm run build
```

- **Accounts:** sign in as `admin` (examiner workspace) or `student` (examinee workspace) with any
  password, or use the two buttons on the login page. A registered account also works.
- **Data:** every endpoint the UI calls is answered in the browser (`src/core/demo/`): 8 exams in
  draft / published / archived states, about 550 sessions with believable report trends, alerts and
  evidence snapshots, and a handful of live sessions. Writes (creating and publishing exams,
  answering, submitting, pausing or terminating a session) change an in-memory store, so the flows
  feel real. Everything resets on a page reload except who is signed in.
- **Live feed:** `/ws/` sockets are simulated in-process: proctor tiles update about once a second,
  the alert feed and bell move, and a proctor's pause or terminate reaches the examinee.
- **Camera:** `getUserMedia` tries the real camera first and falls back to a synthetic moving
  silhouette, so exam setup works on devices without one.
- **No real network:** every request whose path starts with `/api/` or `/media/` is handled by the
  demo, whatever its origin, and an unknown route returns a JSON 404; nothing falls through to a
  real server. `VITE_API_BASE_URL` is ignored in demo mode, so a build configured for the
  production API never calls it.
- **Normal builds are unchanged:** without the flag the demo code is not bundled (it loads through a
  dynamic import from `src/main.tsx` that is removed at build time).
- A small "Demo - sample data, nothing is saved" pill is shown on every screen.

## Appearance

The UI uses the Theria design system: self-hosted Inter / Poppins / Spline Sans Mono, a palette ×
light/dark × background theme engine (Settings → Appearance), glass floating navigation, and
module accent colours.

## Further reading

- Root [README.md](../README.md) - full stack overview
- [REPOSITORY_GUIDE.md](../REPOSITORY_GUIDE.md) - repo map for new contributors
- [docs/deployment.md](../docs/deployment.md) - production build & deploy
