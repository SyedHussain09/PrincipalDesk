# Test strategy

Pure domain tests cover the 20 required attendance cases and 20 payroll golden outputs with explicit expected values. React Testing Library covers accessible rendering and interaction. Playwright covers principal, self-service, mobile width, authorization denial, and axe checks.

SQL tests reset all migrations/seed data, assume Tenant A and Tenant B identities, attempt cross-tenant direct IDs/queries/RPCs/Storage prefixes, and assert RLS. Staging adds Realtime, signed-URL, Edge Function, and export adversarial tests because those need running services.

Python tests cover timezone validation, idempotent durability, CSV normalization, the mock adapter, and failed-sync retention. Tauri validation checks schema/capabilities and platform builds.

Snapshots are not correctness evidence. Release requires actual assertions, a production web build, migration reset, dependency/secret scans, and environment smoke tests.
