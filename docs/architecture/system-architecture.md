# System architecture

PrincipalDesk is a pnpm monorepo with a shared React application delivered as web/PWA and embedded by Tauri 2. Supabase provides Auth, PostgreSQL, PostgREST, Storage, Realtime, Edge Functions, and scheduled jobs.

## Boundaries

- UI primitives render controls and accessible state.
- Feature application code coordinates queries, dialogs, navigation, and user feedback.
- `packages/domain` owns deterministic pure rules.
- `packages/data` validates external rows with Zod and exposes repositories.
- PostgreSQL functions own transactional attendance/payroll operations.
- RLS is the final tenant and self-service boundary.
- Edge Functions authenticate external calls, validate payloads, and invoke database functions.
- The Python bridge reads timestamp adapters and sends to one scoped Edge endpoint.

## Request paths

Authenticated browser operations carry the Supabase user JWT. Browser-visible keys are anonymous project identifiers, not authorization. The device bridge carries only a revocable connection token; the Edge Function hashes and compares it before using its server credential. Service-role credentials exist only in Edge runtime secrets and trusted deployment jobs.

## Availability

The shell and local attendance queue tolerate short network interruptions. The application clearly distinguishes authoritative live state from queued local state. Realtime is an optimization: every event triggers query invalidation/refetch, and the UI never claims “live” when the subscription is unhealthy.

## Environments

Local validation uses fictional data and production uses one Supabase project and Storage
environment. Production data is never copied locally. Database migrations are forward-only
artifacts; recovery relies on backups and documented corrective migrations rather than destructive
history editing.
