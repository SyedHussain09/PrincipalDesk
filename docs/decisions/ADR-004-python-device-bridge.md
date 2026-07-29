# ADR-004: Optional scoped Python device bridge

Status: accepted · 2026-07-30

## Decision

Use Python only for optional external attendance timestamp normalization and durable delivery. Provide mock and CSV-folder adapters, Pydantic validation, SQLite queue, bounded HTTP retries, structured logs, keyring secret storage, and PyInstaller packaging.

## Rationale

Python has strong device/file tooling and can run near terminals, while PostgreSQL remains the application backend. A scoped connection token limits compromise compared with distributing a service-role key.

## Consequences

No Celery, Redis, broker, or permanent Python API. The bridge handles no biometric templates and no payroll logic. Vendor adapters must satisfy the same protocol/security tests.
