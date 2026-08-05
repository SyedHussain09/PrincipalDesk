# Supabase deployment

Create the `principaldesk-production` project in the intended region. Enable required extensions
(`pgcrypto`, `citext`, pgTAP for test, and pg_cron on hosted projects), email templates, the strong
password policy, SMTP, and the approved backup process.

## Deploy

```bash
supabase link --project-ref <production-ref>
supabase db push --dry-run
supabase db push
supabase functions deploy attendance-ingest
supabase functions deploy export-report
supabase functions deploy invite-tenant-owner
supabase functions deploy notification-dispatch --no-verify-jwt
supabase secrets set ALLOWED_ORIGIN=https://principaldesk.netlify.app PUBLIC_SITE_URL=https://principaldesk.netlify.app
supabase secrets set CRON_SHARED_SECRET=...
```

`notification-dispatch` uses its cron secret because it is not a user call. Attendance/export validate users or scoped devices themselves. Never use `--no-verify-jwt` as the only authorization boundary.

Enter secret values directly in protected provider/CLI prompts. Do not paste them into chat, commit
them, or expose them as `VITE_` values.

After deploy, create/verify private buckets and policies from migrations, configure cron
invocations, run Tenant A/B API tests, Realtime isolation, signed-URL probes, and migration
verification. Seed files are local-only and must never run against staging or production.

Create the first platform owner through a trusted server-side admin process and set
`app_metadata.platform_role=admin`. Platform-owner access uses a verified invite-only account,
strong password, recovery email and server-side role checks; no authenticator application is required.

Every production release repeats local validation, backup confirmation, migration dry-run where
available, migration, functions, a controlled smoke test, and monitoring. Rollback uses an
application release rollback plus a corrective forward migration; destructive down-migrations are
not automatic.
