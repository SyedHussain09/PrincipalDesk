# Supabase deployment

Create separate staging and production projects in the intended region. Enable required extensions (`pgcrypto`, `citext`, pgTAP for test, and pg_cron on hosted projects), email templates, MFA policy where required, SMTP, and point-in-time recovery according to plan.

## Deploy

```bash
supabase link --project-ref <staging-ref>
supabase db push --dry-run
supabase db push
supabase functions deploy attendance-ingest
supabase functions deploy export-report
supabase functions deploy notification-dispatch --no-verify-jwt
supabase secrets set ALLOWED_ORIGIN=https://staging.example.com CRON_SHARED_SECRET=...
```

`notification-dispatch` uses its cron secret because it is not a user call. Attendance/export validate users or scoped devices themselves. Never use `--no-verify-jwt` as the only authorization boundary.

After deploy, create/verify private buckets and policies from migrations, configure cron invocations, run Tenant A/B API tests, Realtime isolation, signed-URL probes, and migration verification. Seed files are local-only.

Production promotion repeats dry-run, backup/PITR confirmation, migration, functions, smoke tests, and monitoring. Rollback uses an application release rollback plus a corrective forward migration; destructive down-migrations are not automatic.
