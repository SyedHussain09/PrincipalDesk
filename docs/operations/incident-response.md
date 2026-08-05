# Incident response runbook

Use this process for security, privacy, availability, data-integrity, payment-record, or customer
access incidents. Store the real contact list and provider credentials in the private operations
register, not in this repository.

## Severity

| Level | Example                                                                         | Initial response target |
| ----- | ------------------------------------------------------------------------------- | ----------------------- |
| SEV-1 | Cross-tenant exposure, account takeover, destructive data loss, total outage    | 30 minutes              |
| SEV-2 | One tenant blocked, payroll integrity risk, invite/auth failure, partial outage | 2 hours                 |
| SEV-3 | Degraded feature with a safe workaround                                         | Same business day       |
| SEV-4 | Cosmetic or low-risk defect                                                     | Planned release         |

## Response flow

1. **Detect and record:** timestamp, reporter, affected organization(s), release version, symptoms,
   and a neutral incident reference. Do not copy unnecessary personal data into tickets or chat.
2. **Assign command:** one incident commander coordinates decisions; one technical lead investigates;
   one communications owner handles customer updates.
3. **Contain:** disable the smallest affected capability, account, tenant, function, or release.
   Never remove RLS or broaden access to diagnose an incident.
4. **Preserve evidence:** retain relevant provider logs, audit rows, deploy IDs, database state, and
   timestamps before changing the system.
5. **Eradicate and recover:** rotate compromised credentials, deploy a reviewed fix or rollback, and
   follow the backup/restore runbook when data integrity is uncertain.
6. **Verify:** test password authentication, Tenant A/Tenant B isolation, affected workflows, audit
   continuity, and monitoring before closing the incident.
7. **Communicate:** provide factual impact, current status, workarounds, and next-update time. The
   business owner must obtain qualified advice for any legally required notification.
8. **Review:** within five working days, document cause, timeline, impact, controls that failed,
   corrective owners, and due dates.

## Immediate containment controls

- Netlify: roll back or disable the affected production deploy
- Supabase: revoke sessions, rotate exposed secrets, disable a compromised user/device, and pause
  affected jobs or Edge Functions
- Tenant risk: suspend only the affected organization when possible
- WhatsApp/support: never request passwords, OTPs, recovery codes, service-role keys, or full
  customer exports
- Android/desktop: stop distribution of the affected artifact and retain the last known-good signed
  release

## Closure evidence

An incident is closed only when service is stable, the customer impact is understood, security and
isolation tests pass, alerts are normal, communications are complete, and corrective actions have
named owners.
