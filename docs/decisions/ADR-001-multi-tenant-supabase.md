# ADR-001: Shared-schema multi-tenant Supabase

Status: accepted · 2026-07-30

## Decision

Use one normalized shared PostgreSQL schema per environment. Every tenant business row carries `tenant_id`; RLS, capability helpers, security-invoker views, private Storage prefixes, and adversarial tests enforce isolation.

## Rationale

This supports repeatable SaaS provisioning, consistent migrations, aggregate platform operations, and Supabase Auth/Realtime/Storage without per-tenant infrastructure. The principal risk is an isolation bug, so database enforcement and Tenant A/B release tests are mandatory.

## Consequences

Repositories must always supply tenant context but cannot be trusted as the boundary. Raw service-role access is limited to server jobs/Edge Functions. Support access is explicit and temporary.
