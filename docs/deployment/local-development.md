# Local development

1. Install Node 24 LTS, pnpm 11.9, Docker Desktop, Supabase CLI, and Git.
2. Run `pnpm install --frozen-lockfile`.
3. Copy `.env.example` to `.env.local`.
4. Run `supabase start` and copy the local API URL/anon key into `.env.local`.
5. Run `supabase db reset`; this applies ordered migrations and fictional seed data.
6. Run `pnpm dev` and open `http://127.0.0.1:5173`.

Use `supabase status` for ports/keys, `supabase migration new <name>` for new history, and `supabase db diff --use-migra` only as review input. Never edit a migration already applied in a shared environment; add a corrective migration.

Run `pnpm check`, `supabase test db`, Python tests, and Playwright before pushing. The guided pilot is permitted only in development or with `VITE_DEMO_MODE=true`; production must leave it false.

If the local database is disposable, `supabase db reset` is the standard recovery. Do not point a local `.env` at production. Use separate CLI project links and confirm the project ref before any remote migration command.
