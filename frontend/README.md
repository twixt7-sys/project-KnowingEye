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

## Staging

The `staging` branch is the deploy target for work that is not on `main` yet. Pushes and PRs to
`staging` run `.github/workflows/staging.yml`:

| Step | Gate |
|------|------|
| Lint | `biome check .`; fails only if the error count rises above the baseline of 464 (`LINT_BASELINE_ERRORS`). |
| Type check | `tsc -p tsconfig.app.json --noEmit --ignoreDeprecations 6.0`; fails only if the error count rises above the baseline of 15 (`TSC_BASELINE_ERRORS` in the workflow). Lower the number as errors are fixed. |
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

## Appearance

The UI uses the Theria design system: self-hosted Inter / Poppins / Spline Sans Mono, a palette ×
light/dark × background theme engine (Settings → Appearance), glass floating navigation, and
module accent colours.

## Further reading

- Root [README.md](../README.md) - full stack overview
- [REPOSITORY_GUIDE.md](../REPOSITORY_GUIDE.md) - repo map for new contributors
- [docs/deployment.md](../docs/deployment.md) - production build & deploy
