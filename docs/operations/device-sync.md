# Device synchronization

Provision one `external_device_connection` per physical/logical source and branch. Generate a random scoped token, store only its SHA-256 hash server-side, and place the raw token in the bridge host’s OS keyring. Verify staff mappings without biometric data.

Monitor sync runs for received, accepted, rejected, cursor, duration, and redacted failure summary. Duplicate retries with the same idempotency key are successful no-ops. Late timestamps may enter pending verification.

For outage recovery:

1. Stop duplicate bridge instances.
2. Back up the SQLite queue.
3. Restore network/time synchronization.
4. Run one bounded sync and compare accepted/rejected counts.
5. Resolve mapping/time/geofence exceptions in PrincipalDesk.
6. Rotate the scoped token if exposure is suspected.

Never paste a service-role key into bridge configuration or logs. Never ingest fingerprint/face templates.
