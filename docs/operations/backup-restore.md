# Backup and restore runbook

This runbook is a production release gate. Do not mark backups as complete because migrations or
application code exist; record provider evidence that the controls below are enabled and that a
restore has succeeded.

## Recovery objectives

The business owner must approve an RPO and RTO before the first customer is onboarded. The proposed
starting targets are:

- Database RPO: 15 minutes when the selected Supabase plan provides PITR; otherwise the documented
  automated-backup interval
- Application RTO: 4 hours for a normal data incident
- Critical access/security incident response: begin within 30 minutes
- Private document RPO: match the database RPO or maintain a tested regeneration/export process

Record the approved values, Supabase plan, retention window, and accountable owner in the private
operations register.

## What must be protected

1. PostgreSQL data, schema, functions, RLS policies, and audit records
2. Private Supabase Storage objects such as exported reports or documents
3. Netlify configuration and the exact Git commit for each release
4. Edge Function configuration, cron schedules, email templates, and provider settings
5. Android signing material and recovery instructions in encrypted, access-controlled storage

Supabase database backups do not preserve the actual Storage objects. Back up those objects
separately or prove that every object can be regenerated safely. Never put database dumps,
service-role keys, signing keys, or customer records in this repository.

## Current production configuration (Supabase Free launch phase)

The repository contains `.github/workflows/production-backup.yml`. It runs on GitHub-hosted
infrastructure twice per day, so Docker and backup archives do not consume the operator's computer.
Each successful run:

1. exports roles, schema, data, and Supabase migration history;
2. downloads every object from every Supabase Storage bucket using the service role;
3. verifies hashes and sizes for the Storage export;
4. restores the database into an isolated local recovery database on the runner;
5. restores and re-downloads the Storage objects against the runner's local Supabase stack;
6. encrypts the complete archive with AES-256-CBC/PBKDF2 and verifies a decrypt round trip; and
7. retains only the encrypted artifact and checksum for 14 days.

Required private GitHub Actions secrets are `SUPABASE_DB_PASSWORD`,
`SUPABASE_SERVICE_ROLE_KEY`, and `BACKUP_ENCRYPTION_PASSPHRASE`. Never paste these values into an
issue, workflow file, source file, chat, or build log. GitHub must keep the source repository private.

The launch-phase target is therefore a 12-hour backup interval with 14 days of encrypted retention.
GitHub opens or updates a production incident issue when a backup or either restore verification
fails. Upgrade Supabase and enable provider-managed daily backups or PITR before promising a smaller
RPO to customers.

## Production configuration

1. Enable the automated backup/PITR option that satisfies the approved RPO.
2. Limit backup administration to named platform owners using unique passwords and verified recovery email.
3. Keep the encrypted Storage export and restore verification workflow enabled.
4. Keep a release ledger containing the Git commit, database migration, function version, backup
   state, deploy time, and operator.
5. Review backup success daily and alert on missed or failed jobs.
6. Retain restore-drill evidence without retaining unnecessary customer data.

## Monthly restore drill

Use an isolated recovery project, never staging or production:

1. Record the incident scenario, source backup timestamp, production migration version, expected RPO,
   and start time.
2. Restore the database into the isolated recovery project.
3. Apply only migrations newer than the restore point.
4. Restore or regenerate the selected private Storage objects.
5. Compare organization, membership, staff, attendance, subscription, payment, payroll, and audit
   row counts against the recorded baseline.
6. Run the Tenant A/Tenant B isolation suite, RLS probes, password-session/platform-admin checks, golden payroll
   calculations, signed-URL tests, and one web smoke test.
7. Record achieved RPO/RTO, anomalies, approver, and corrective actions.
8. Destroy the recovery project and temporary exports securely after evidence is approved.

`PRODUCTION_RESTORE_DRILL_CONFIRMED=true` is allowed only after this drill succeeds.

## Production restore

1. Declare the incident and name one incident commander.
2. Freeze writes when continued writes could worsen damage.
3. Preserve logs and forensic evidence; do not overwrite the affected system first.
4. Identify the last known-good point and obtain two-person approval for the restore.
5. Notify affected internal stakeholders and customers according to the incident runbook.
6. Restore into an isolated project first and complete the validation steps above.
7. Redirect the application only after tenant isolation and authentication checks pass.
8. Reconcile offline/queued events idempotently and confirm web, PWA, desktop, and mobile clients can
   reconnect.
9. Rotate credentials after any suspected credential compromise.
10. Monitor closely, close the write freeze, and complete a post-incident review.

A Netlify rollback restores only a web bundle. It does not restore database data or reverse a
database migration.
