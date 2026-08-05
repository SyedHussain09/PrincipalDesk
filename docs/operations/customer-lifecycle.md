# Customer lifecycle runbook

Use one organization record per client. Do not clone the application or create client-specific
source branches; configuration, plan entitlements, limits, and tenant data provide the separation.

## Lead and sale

1. Start the sales conversation through the configured PrincipalDesk WhatsApp number.
2. Record the prospective legal/display name, decision maker, expected staff/campuses, required
   modules, and target start date in the private sales register.
3. Agree privately on monthly-first or yearly terms, plan limits, setup work, grace period,
   cancellation/refund rule, and support expectations.
4. Issue the approved invoice/reference outside the public application.
5. Create the tenant only after the order is approved; never reuse a former customer's tenant.

## Setup and activation

1. Create the organization in `onboarding` state with the contracted plan and limits.
2. Invite the owner by verified work email; never create or exchange their password.
3. Confirm the owner signs in with the invited work email and sees only their organization.
4. Complete the tenant-onboarding runbook with fictional or approved test data.
5. Record the first payment reference and contracted period.
6. Activate only after identity, policy, attendance/payroll dry run, backup, and acceptance checks
   pass.

## Monthly operation and renewal

1. Review renewals seven days before the due date and contact the customer privately.
2. After manual payment is independently confirmed, record amount, currency, method, external
   reference, received date, covered period, and operator notes.
3. Never mark a subscription paid from a WhatsApp screenshot alone when a bank/account check is
   available.
4. The platform owner extends access; the customer sees status and renewal date, not private sales
   notes or other organizations.
5. Audit plan, entitlement, limit, status, and payment changes.

## Past due, restriction, and restoration

1. Apply the contracted reminder and grace-period policy consistently.
2. Restriction must preserve customer data and allow the minimum agreed owner/export/support access.
3. Never delete data automatically because a monthly payment is late.
4. Restore access only after payment/approval is verified and log who restored it.

## Cancellation and offboarding

1. Verify the authorized customer contact and effective cancellation date.
2. Freeze new operational writes at the agreed time.
3. Provide the contracted export in a secure, time-limited manner and record checksum/receipt.
4. Revoke active sessions, device credentials, invitations, and approved support sessions.
5. Retain data only for the approved contractual/legal period, then use a two-person deletion
   approval.
6. Delete tenant records/storage using a reviewed tenant-scoped procedure, verify no cross-tenant
   impact, and record completion evidence.

Production legal documents must define the real grace, retention, export, refund, and deletion
rules before paid sales begin.
