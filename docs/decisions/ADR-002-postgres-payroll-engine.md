# ADR-002: PostgreSQL payroll engine

Status: accepted · 2026-07-30

## Decision

Calculate authoritative payroll in transactional PostgreSQL functions using integer paisa, effective records, deterministic versions, evidence snapshots, proposal decisions, and a guarded state machine.

## Rationale

Payroll must be retry-safe, explainable, close to source data, and protected from browser/Python divergence. Database transactions provide strong uniqueness and locking.

## Consequences

TypeScript may simulate rules for preview but cannot finalize payroll. Python never duplicates payroll. Changes require migration, golden outputs, calculation-version update, and stale-source behavior.
