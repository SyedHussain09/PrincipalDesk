# Payroll runbook

## Prepare

Confirm the period, effective contracts/components, attendance coverage, approved leave, unresolved payroll-blocking exceptions, policy/calculation version, and prior recoveries. Resolve or document source issues.

## Generate and review

Generate a new draft. Verify source fingerprint and stale flag. Review gross/net totals, staff warnings, every proposed adjustment, divisor/rounding evidence, joiners/exits, mid-period salary changes, and payment methods. Approve or reject proposals individually with a note.

## Control

Submit draft to review. A separately capable actor approves, then locks. Locking requires current sources and no undecided proposal. Generate/check payslips. Recording a payment requires reference, method, amount, currency, and timestamp; PrincipalDesk does not transfer funds.

## Correction

Never update a locked item/component. Reverse the run or payment with a reason and actor, correct source data through its own workflow, generate a new run, and preserve the relationship/evidence.

After every state change verify the approval ledger, audit event, notification, and staff-visible result.
