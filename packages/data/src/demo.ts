import { rankAttentionItems } from "@nizamhq/domain";
import type { StaffTodayStatus } from "@nizamhq/domain";
import type { AuthenticatedContext, BranchOption, TodayWorkspace } from "./types";

export const pilotTenantId = "10000000-0000-4000-8000-000000000001";
export const pilotBranchId = "20000000-0000-4000-8000-000000000001";

export const pilotBranches: BranchOption[] = [
  { id: pilotBranchId, name: "Gulberg Campus", code: "GLB" },
  { id: "20000000-0000-4000-8000-000000000002", name: "Johar Town Campus", code: "JTC" }
];

export const pilotContext: AuthenticatedContext = {
  userId: "30000000-0000-4000-8000-000000000001",
  email: "principal@nizamhq.local",
  fullName: "Amina Rahman",
  isPlatformAdmin: false,
  memberships: [
    {
      id: "40000000-0000-4000-8000-000000000001",
      tenantId: pilotTenantId,
      tenantName: "Horizon Learning Network",
      branchIds: pilotBranches.map((branch) => branch.id),
      roleNames: ["PRINCIPAL"],
      capabilities: [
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
        "audit.read",
        "tenant.settings.manage",
        "branches.manage"
      ]
    }
  ]
};

const pilotStaff: StaffTodayStatus[] = [
  {
    id: "50000000-0000-4000-8000-000000000001",
    fullName: "Maryam Sadiq",
    staffCode: "GLB-014",
    roleLabel: "Mathematics",
    status: "missing_check_in",
    firstCheckIn: null,
    lastCheckOut: null,
    exceptionCount: 1,
    payrollImpacting: true
  },
  {
    id: "50000000-0000-4000-8000-000000000002",
    fullName: "Hamza Farooq",
    staffCode: "GLB-008",
    roleLabel: "Academic coordination",
    status: "present",
    firstCheckIn: "2026-07-30T03:27:00.000Z",
    lastCheckOut: null,
    exceptionCount: 0,
    payrollImpacting: false
  },
  {
    id: "50000000-0000-4000-8000-000000000003",
    fullName: "Noor Fatima",
    staffCode: "GLB-021",
    roleLabel: "English",
    status: "late_within_grace",
    firstCheckIn: "2026-07-30T03:36:00.000Z",
    lastCheckOut: null,
    exceptionCount: 0,
    payrollImpacting: false
  },
  {
    id: "50000000-0000-4000-8000-000000000004",
    fullName: "Bilal Qureshi",
    staffCode: "GLB-006",
    roleLabel: "Administration",
    status: "present",
    firstCheckIn: "2026-07-30T03:18:00.000Z",
    lastCheckOut: null,
    exceptionCount: 0,
    payrollImpacting: false
  },
  {
    id: "50000000-0000-4000-8000-000000000005",
    fullName: "Meher Khan",
    staffCode: "GLB-017",
    roleLabel: "Science",
    status: "on_leave",
    firstCheckIn: null,
    lastCheckOut: null,
    exceptionCount: 0,
    payrollImpacting: false
  },
  {
    id: "50000000-0000-4000-8000-000000000006",
    fullName: "Usman Tariq",
    staffCode: "GLB-024",
    roleLabel: "Facilities",
    status: "late_beyond_grace",
    firstCheckIn: "2026-07-30T03:52:00.000Z",
    lastCheckOut: null,
    exceptionCount: 1,
    payrollImpacting: false
  },
  {
    id: "50000000-0000-4000-8000-000000000007",
    fullName: "Sana Iqbal",
    staffCode: "GLB-011",
    roleLabel: "Early years",
    status: "present",
    firstCheckIn: "2026-07-30T03:21:00.000Z",
    lastCheckOut: null,
    exceptionCount: 0,
    payrollImpacting: false
  }
];

export function getPilotTodayWorkspace(): TodayWorkspace {
  const present = pilotStaff.filter((staff) =>
    ["present", "late_within_grace", "late_beyond_grace"].includes(staff.status)
  ).length;
  const late = pilotStaff.filter((staff) => staff.status.startsWith("late")).length;
  const absent = pilotStaff.filter((staff) =>
    ["absent", "missing_check_in"].includes(staff.status)
  ).length;
  const onLeave = pilotStaff.filter((staff) => staff.status === "on_leave").length;

  const attention = rankAttentionItems([
    {
      id: "60000000-0000-4000-8000-000000000001",
      kind: "payroll_blocking",
      title: "Missing check-in may hold payroll",
      explanation:
        "This attendance case affects a prepared payroll period, so it is prioritized before routine exceptions.",
      staffName: "Maryam Sadiq",
      localDate: "2026-07-30",
      state: "awaiting_manager",
      payrollImpacting: true
    },
    {
      id: "60000000-0000-4000-8000-000000000002",
      kind: "leave_begins_today",
      title: "Leave begins today",
      explanation: "The leave request starts today and needs a decision before attendance closes.",
      staffName: "Hira Ahmed",
      localDate: "2026-07-30",
      state: "awaiting_manager",
      payrollImpacting: false
    },
    {
      id: "60000000-0000-4000-8000-000000000003",
      kind: "correction_request",
      title: "Checkout correction requested",
      explanation: "A staff member supplied evidence for yesterday's missing checkout.",
      staffName: "Saad Malik",
      localDate: "2026-07-29",
      state: "awaiting_manager",
      payrollImpacting: false
    }
  ]);

  return {
    summary: {
      localDate: "2026-07-30",
      expected: pilotStaff.length,
      present,
      late,
      absent,
      onLeave,
      missingCheckIn: 1,
      missingCheckOut: 0,
      pendingLeave: 1,
      openCorrections: 1,
      offlinePending: 1,
      payrollBlocking: 1,
      lastUpdatedAt: new Date().toISOString()
    },
    staff: pilotStaff,
    attention,
    payroll: {
      periodId: "70000000-0000-4000-8000-000000000001",
      label: "July 2026",
      state: "draft",
      resolvedDays: 694,
      totalDays: 713,
      blockingCases: 1,
      isStale: false
    }
  };
}
