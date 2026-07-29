# Python device bridge architecture

The optional bridge is a small, installable process near an external timestamp source. It is not the application backend and does not calculate attendance or payroll.

Adapters implement a single timestamp protocol. Version one includes deterministic mock and CSV-folder adapters; a vendor adapter may normalize a terminal’s timestamp export. Records contain staff mapping, check-in/out, occurrence time, source reference, tenant/branch/connection IDs, and idempotency key. They contain no fingerprint, face, iris, or other biometric template.

SQLite uses WAL and full synchronous writes for a durable ordered queue. HTTP retry is bounded with jitter. Errors are structured and redacted. The scoped device token is stored in the operating-system keyring, is limited to one connection/branch, and can be revoked without rotating application credentials.

The Edge Function hashes the presented token, compares it in constant time with the connection record, verifies tenant/branch/source, and then submits to the same append-only attendance function. PostgreSQL remains authoritative.
