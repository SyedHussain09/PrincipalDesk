# Row-level security model

Every exposed tenant business table has RLS enabled. `app_private.can_access_tenant` checks an active membership, a valid support session, or platform-admin claim. It is necessary but not sufficient for sensitive tables.

`app_private.has_capability` resolves membership roles and permissions or the explicit support-session capability allowlist. Sensitive tables add purpose rules:

- directory reads require staff capability or own staff ID;
- contracts/salary require contract capability or own staff ID;
- attendance/leave require management capability or own staff ID;
- payroll rows/payslips/disputes require payroll capability or own staff ID;
- notifications are user-owned;
- audit/export require dedicated capabilities;
- platform support sessions are visible to the requester, tenant owner, or platform admin.

Functions are `security definer` only when a transaction needs authority beyond individual table statements. They pin `search_path`, validate actor/tenant/source/state, and revoke default public execution. Views use `security_invoker`.

Storage buckets are private. Object names start with `{tenant_id}/`; policies parse that prefix and require both tenant access and the bucket-specific capability. Signed URLs are short-lived and never persisted in audit payloads.

The pgTAP suite assumes Tenant A, probes Tenant B direct IDs/queries/RPCs/Storage prefix, and
verifies zero access. Before customer activation, a controlled fictional production organization
also verifies Realtime, Edge, signed-URL, and export paths.
