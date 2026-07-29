# Core workflows

## Daily attendance

1. A signed-in staff member, kiosk, authorized manager, import, offline client, or scoped bridge submits a timestamp with an idempotency key.
2. The server validates tenant, branch, actor, device/source, time, and duplication.
3. The event is appended and the local business date is derived in the tenant timezone.
4. `recalculate_attendance_day` loads the effective staff, shift, policy, calendar, leave, and events.
5. The derived day and related exception are updated transactionally.
6. The narrow Realtime subscription invalidates the affected Today query.

## Correction and leave

A staff request preserves the original record. An authorized manager approves, rejects, or asks for clarification with a note. Approval creates an auditable event, appends the correction where relevant, recalculates attendance, marks an affected payroll draft stale, and creates a notification.

## Payroll

The manager opens a period, verifies source readiness, and generates an idempotent draft. Contract/salary versions, attendance evidence, divisor, rounding, and calculation version are stored. Attendance deductions begin as proposals. All proposals need a decision before approval or lock. Payment is an evidence record, not a bank operation. A locked or paid run changes only through reversal.

## Staff payroll question

The staff member selects their payroll line, explains the question, and optionally adds private evidence. A payroll manager responds or initiates a controlled correction/reversal. Every transition is recorded and the staff member is notified.
