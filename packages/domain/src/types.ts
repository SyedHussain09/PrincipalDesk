import { z } from "zod";

export const capabilityNames = [
  "tenant.settings.manage",
  "branches.manage",
  "staff.read",
  "staff.manage",
  "contracts.read",
  "contracts.manage",
  "attendance.read",
  "attendance.capture",
  "attendance.correct",
  "leave.review",
  "policy.manage",
  "payroll.read",
  "payroll.prepare",
  "payroll.approve",
  "payroll.lock",
  "payroll.mark_paid",
  "reports.export",
  "audit.read"
] as const;

export type Capability = (typeof capabilityNames)[number];

export const attendanceStatusSchema = z.enum([
  "expected",
  "present",
  "late_within_grace",
  "late_beyond_grace",
  "absent",
  "on_leave",
  "weekly_off",
  "holiday",
  "missing_check_in",
  "missing_check_out",
  "pending_verification"
]);

export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;

export const attendanceEventSchema = z.object({
  id: z.uuid(),
  tenantId: z.uuid(),
  branchId: z.uuid(),
  staffId: z.uuid(),
  eventType: z.enum(["check_in", "check_out", "break_start", "break_end"]),
  occurredAt: z.iso.datetime({ offset: true }),
  receivedAt: z.iso.datetime({ offset: true }),
  source: z.enum(["qr", "kiosk_pin", "manual", "import", "external_device", "offline_sync"]),
  sourceReference: z.string().max(200).nullable(),
  deviceId: z.uuid().nullable(),
  idempotencyKey: z.string().min(16).max(160),
  offlineCreatedAt: z.iso.datetime({ offset: true }).nullable(),
  latitude: z.number().gte(-90).lte(90).nullable(),
  longitude: z.number().gte(-180).lte(180).nullable(),
  accuracyMeters: z.number().nonnegative().max(100_000).nullable(),
  verificationStatus: z.enum(["verified", "pending", "rejected", "not_required"]),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
});

export type AttendanceEvent = z.infer<typeof attendanceEventSchema>;

export type StaffTodayStatus = {
  id: string;
  fullName: string;
  staffCode: string;
  roleLabel: string;
  status: AttendanceStatus;
  firstCheckIn: string | null;
  lastCheckOut: string | null;
  exceptionCount: number;
  payrollImpacting: boolean;
};

export type TodaySummary = {
  localDate: string;
  expected: number;
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  missingCheckIn: number;
  missingCheckOut: number;
  pendingLeave: number;
  openCorrections: number;
  offlinePending: number;
  payrollBlocking: number;
  lastUpdatedAt: string;
};

export const exceptionPriorityKinds = [
  "payroll_blocking",
  "missing_check_in",
  "missing_check_out",
  "leave_begins_today",
  "correction_request",
  "device_import_failure",
  "informational"
] as const;

export type ExceptionPriorityKind = (typeof exceptionPriorityKinds)[number];

export type AttentionItem = {
  id: string;
  kind: ExceptionPriorityKind;
  title: string;
  explanation: string;
  staffName: string | null;
  localDate: string;
  state: "open" | "awaiting_staff" | "awaiting_manager" | "resolved";
  payrollImpacting: boolean;
};

export type Money = {
  amountPaisa: number;
  currency: "PKR" | string;
};

export type PayrollState =
  | "draft"
  | "review"
  | "approved"
  | "locked"
  | "partially_paid"
  | "paid"
  | "reversed";
