# Product brief

PrincipalDesk is a configurable, multi-tenant staff-operations product for schools, colleges, academies, and education networks. Its promise is simple: daily staff operations under control.

The primary outcome is management confidence. A leader opening Today should understand attendance, unresolved decisions, and payroll readiness without reconciling spreadsheets or visiting several screens. The product therefore prioritizes exceptions and evidence instead of maximizing dashboards.

## Product principles

- PostgreSQL is the source of truth for attendance and payroll.
- Raw attendance events are append-only; corrections add evidence.
- A proposed salary adjustment is never silently final.
- Effective dates apply to contracts, shifts, policies, and entitlements.
- Locked payroll is immutable and changed through controlled reversal.
- Staff see only their own records unless separately authorized.
- Tenant isolation is enforced in the database, not just navigation.
- Offline support is narrow: attendance capture queues; policy and payroll decisions remain online.
- English and Urdu share the same information architecture with correct RTL behavior.

Success means a principal can act from a 360-pixel phone, a payroll manager can explain every paisa, a staff member can raise a question, and a platform operator can support a tenant without permanent access.
