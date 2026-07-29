# Data model

All tenant business rows carry `tenant_id`. UUIDs are identifiers; timestamps are UTC `timestamptz`; frequent business-date access uses explicit `local_date` derived in the tenant timezone (default `Asia/Karachi`). Monetary values are integer paisa in `bigint`.

## Domains

- Platform: tenants, settings, branches, plans, subscriptions, entitlements, flags, support sessions.
- Identity: profiles, memberships, roles, permissions, role mappings, registered devices.
- People: staff, departments, designations, contracts, components, payment methods, private documents.
- Schedule/policy: shifts, effective assignments, holiday calendars/days, policy versions, leave types/balances/requests/events.
- Attendance: append-only events, derived days, corrections, exceptions/events, kiosks, device connections/syncs, imports/rows.
- Payroll: periods/runs/items/components, proposed adjustments, approvals, payments, payslips, disputes/events.
- Operations: notifications/deliveries, jobs/failures, audit logs, export jobs.

## Invariants

- tenant staff code and attendance idempotency key are unique;
- one derived attendance day exists per tenant, staff, and local date;
- one payroll item exists per run/staff;
- membership is unique per user/tenant;
- effective ranges are ordered;
- locked payroll evidence cannot be updated or deleted;
- attendance events cannot be updated or deleted;
- private Storage objects begin with the owning tenant UUID.

Common indexes cover tenant/date, tenant/staff, tenant/branch/status, effective dates, unresolved exceptions, payroll period/staff, and idempotency keys. See ordered SQL migrations for executable details.
