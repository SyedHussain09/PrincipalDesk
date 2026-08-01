# PrincipalDesk

PrincipalDesk is a multi-tenant staff operations and payroll-control product for education-sector leaders. It answers three daily questions quickly: who is present, what needs attention, and whether payroll is ready and explainable.

The product contains exactly seven operational modules:

1. Today Command Center
2. Smart Attendance
3. Exceptions and Leave
4. Calendar and Policy Engine
5. Payroll Control
6. People and Contract Vault
7. Audit, Reports and Staff Self-Service

Tenant settings, subscription controls, support sessions, and platform health support those modules; they are not additional product modules. Student information, admissions, grading, fees, LMS, and parent portals are deliberately out of scope.

## Architecture

```mermaid
flowchart LR
  U["Web / PWA / Tauri user"] --> W["React + Vite workspace"]
  D["Scoped device bridge"] --> E["Supabase Edge Function"]
  W --> A["Supabase Auth"]
  W --> E
  W --> R["PostgREST + Realtime"]
  E --> F["Capability-checked PostgreSQL functions"]
  R --> P["PostgreSQL with RLS"]
  F --> P
  P --> S["Private Storage"]
  P --> C["Cron / idempotent jobs"]
```

PostgreSQL is the authority for attendance derivation and payroll calculation. React contains presentation and application orchestration, not duplicated business rules. Python is an optional edge adapter for external device timestamps only.

## Repository

- `apps/web`: shared React application and PWA
- `apps/tauri`: Tauri 2 Windows and Android shell
- `packages/domain`: deterministic attendance, payroll, and priority rules
- `packages/data`: validated repositories, Supabase adapters, and IndexedDB queue
- `packages/ui`: accessible design-system primitives
- `supabase`: migrations, functions, seed, RLS, Storage, Realtime, and SQL tests
- `services/device-bridge-python`: optional scoped timestamp bridge
- `tests/e2e`: Playwright workflows and axe accessibility checks
- `docs`: product, architecture, security, deployment, operations, and ADRs

## Prerequisites

- Node.js 24 LTS (minimum `22.13.0`)
- pnpm `11.9.0`
- Docker Desktop and Supabase CLI for the local backend
- Rust stable and platform prerequisites for Tauri
- Python 3.11+ for the optional bridge

The web workspace pins Vite 7 because the selected stable PWA integration supports Vite through major 7. This is documented in `docs/decisions/ADR-003-pwa-and-tauri.md`.

## Local setup

```bash
pnpm install --frozen-lockfile
copy .env.example .env.local
supabase start
supabase db reset
pnpm dev
```

Open `http://127.0.0.1:5173`. With no live credentials, local development exposes an explicitly labelled guided pilot. It is isolated from production mode and still exercises application state, validation, calculations, routing, and controls.

Seeded local accounts use the password `PrincipalDesk!Local2026`:

- `principal.a@principaldesk.local`
- `payroll.a@principaldesk.local`
- `staff.a@principaldesk.local`
- `owner.b@principaldesk.local`

Never reuse these credentials outside local development.

## Environment variables

Only browser-public values may use the `VITE_` prefix:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
VITE_APP_ENV
VITE_APP_VERSION
VITE_DEMO_MODE
```

Edge Function secrets such as `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SHARED_SECRET`, and `ALLOWED_ORIGIN` belong in Supabase secrets. A service-role key must never enter the browser, Tauri webview, mobile package, Python bridge, repository, or a `VITE_` variable.

## Supabase

```bash
supabase start
supabase db reset
supabase test db
supabase functions serve --env-file supabase/.env.local
supabase functions deploy attendance-ingest
supabase functions deploy export-report
supabase functions deploy notification-dispatch
```

Migrations create the normalized model, indexes, RLS, private buckets, Realtime publication, audit triggers, and deterministic functions. `supabase/seed.sql` creates fictional Tenant A and Tenant B records for isolation testing.

## Tests and checks

```bash
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:sql
pnpm test:python
pnpm test:e2e
pnpm build
pnpm check
```

Playwright browser binaries are installed once with:

```bash
pnpm exec playwright install chromium
```

The SQL suite requires the local Supabase stack. Python tests use:

```bash
python -m pip install -e "services/device-bridge-python[dev]"
python -m pytest services/device-bridge-python/tests
```

## Production web build and Netlify

```bash
pnpm --filter @nizamhq/web build
netlify deploy --dir apps/web/dist
netlify deploy --prod --dir apps/web/dist
```

`netlify.toml` supplies the monorepo build, SPA fallback, content security policy, security headers,
and immutable asset caching. Configure production Supabase values in the Netlify environment.
PrincipalDesk uses local automated checks and a controlled fictional-data verification before
customer activation.

## Tauri

```bash
pnpm --filter @nizamhq/tauri validate
pnpm --filter @nizamhq/tauri build:native
pnpm --filter @nizamhq/tauri android:init
pnpm --filter @nizamhq/tauri android:build
```

Unsigned development artifacts are not commercial releases. Windows and Android signing, updater design, artifacts, and rollback are documented in `docs/deployment/windows.md` and `docs/deployment/android.md`.

## Python device bridge

```bash
python -m pip install -e "services/device-bridge-python[dev]"
principaldesk-device-bridge --config bridge-config.json --queue device-queue.sqlite3
```

Store the scoped connection token in the OS keyring under service `principaldesk-device-bridge` and username equal to the connection UUID. The bridge never receives a service-role credential and never reads or stores biometric templates.

## Troubleshooting

- **Login returns `authentication_not_configured`:** copy local API URL and anon key from `supabase status`.
- **Today is empty:** confirm the selected tenant/branch, run `supabase db reset`, and verify RLS tests.
- **Offline event remains queued:** restore connectivity, keep the same installation identity, and trigger synchronization; do not edit the idempotency key.
- **Payroll reports stale:** resolve source attendance/leave changes and generate a new draft. Never mutate a locked run.
- **Tauri build fails:** verify Rust, WebView2, Windows SDK, Android Studio/NDK, signing variables, and the platform runbook.
- **SQL tests are skipped:** Docker/Supabase CLI is not available; CI must not treat that as evidence of passing.

See `docs/deployment/local-development.md` for the complete local runbook.
