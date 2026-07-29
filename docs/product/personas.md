# Personas and permissions

## Tenant owner

Configures the institution, branches, roles, policies, notification adapters, and subscription-visible settings. This role does not bypass evidence workflows.

## Principal

Starts in Today, reviews ranked operational attention, decides corrections/leave, monitors payroll readiness, and approves or locks payroll when separately capable.

## Attendance manager

Captures authorized manual events, reviews verification failures, manages corrections, and handles leave. Cannot approve payroll unless granted that separate capability.

## Payroll manager

Generates drafts, reviews source freshness and proposed adjustments, records approvals, generates payslips, and records payment. “Mark paid” records evidence; it does not transfer money.

## Staff member

Views only their own attendance, requests, leave, profile, payroll, and payslips. They can request a correction or raise a payroll question. They cannot decide their own request.

## Platform administrator

Provisions tenants, plans, and subscriptions. Tenant data access requires a short-lived, tenant-approved support session with a reason, capability allowlist, expiry, and audit record. Platform status is not a tenant role.

Capabilities are additive and checked by database functions/RLS. Route hiding is never considered authorization.
