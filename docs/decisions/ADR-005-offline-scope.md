# ADR-005: Narrow offline scope

Status: accepted · 2026-07-30

## Decision

Queue attendance capture offline with IndexedDB/Tauri webview persistence and idempotent server reconciliation. Keep payroll, policy, access-control, support, imports, and destructive decisions online-only.

## Rationale

Attendance happens at the network edge and benefits from short-outage tolerance. High-impact decisions require current authorization and authoritative evidence; attempting broad offline conflict resolution would raise risk and complexity.

## Consequences

The UI labels queued versus server-accepted state. Late events may need verification. Sign-out and multi-user devices must preserve scope. Offline success is not presented as an authoritative attendance result.
