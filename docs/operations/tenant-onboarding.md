# Tenant onboarding

1. Verify the commercial order and create the tenant with status `onboarding`.
2. Select a plan and effective entitlements.
3. Create the first branch with timezone and optional geofence.
4. Invite the tenant owner through Supabase Auth; do not exchange a password.
5. Apply a versioned default policy pack in draft.
6. Complete identity/locales, branch, schedule, attendance/payroll policy, staff import, and review.
7. Run the policy simulator and staff import preview.
8. Require tenant-owner confirmation before activating policies or enabling live attendance.
9. Record onboarding completion and audit the activation.

Use fictional or tenant-approved data during dry runs. Verify that the first owner can see only their tenant, staff self-service sees only self, and the subscription state behaves as contracted. Do not enable a support session by default.
