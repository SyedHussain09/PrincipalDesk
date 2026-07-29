# Backup and restore

Enable Supabase automated backups/PITR appropriate to the recovery objective and keep an encrypted, access-controlled export schedule for critical tenant metadata. Storage backup policy must include private documents/payslips or a separately tested regeneration plan.

Quarterly restore drill:

1. Record production migration/version and backup timestamp.
2. Restore into an isolated recovery project—not staging or production.
3. Apply only migrations newer than the restore point.
4. Verify row counts, constraints, RLS, private bucket paths, latest attendance/payroll snapshots, and audit continuity.
5. Run Tenant A/B isolation, golden calculations, and signed-URL tests.
6. Record achieved RPO/RTO and destroy the recovery project securely.

Before a production restore, freeze writes, identify the incident boundary, preserve forensic evidence, notify authorized stakeholders, and prepare client/Edge rollback. Rotate secrets after credential compromise. A restore is not complete until web/Tauri clients reconnect and queued events reconcile idempotently.
