import {
  getPilotTodayWorkspace,
  type OperationsSnapshot,
  type PeopleDirectorySnapshot,
  type StaffDirectoryPerson,
  type TodayWorkspace
} from "@nizamhq/data";
import type { StaffTodayStatus } from "@nizamhq/domain";

const PEOPLE_KEY = "principaldesk:pilot-people:v2";
const ATTENDANCE_KEY = "principaldesk:pilot-attendance:v1";

const initialPeople: PeopleDirectorySnapshot = {
  people: [
    {
      id: "50000000-0000-4000-8000-000000000001",
      version: 1,
      branchId: "20000000-0000-4000-8000-000000000001",
      branchName: "Arooj Campus",
      branchCode: "ARO-01",
      designationId: "d-1",
      designation: "Mathematics Teacher",
      shiftTemplateId: "80000000-0000-4000-8000-000000000001",
      shiftName: "Standard school day",
      staffCode: "ARO-014",
      fullName: "Falak Iftikhar",
      staffType: "teacher",
      workEmail: "falak@principaldesk.demo",
      phone: "+92 300 1000014",
      employmentStatus: "active",
      joinedOn: "2024-08-01",
      exitedOn: null,
      baseSalaryPaisa: 7200000,
      employmentType: "permanent",
      contractStartsOn: "2024-08-01",
      updatedAt: new Date().toISOString()
    },
    {
      id: "50000000-0000-4000-8000-000000000002",
      version: 1,
      branchId: "20000000-0000-4000-8000-000000000001",
      branchName: "Arooj Campus",
      branchCode: "ARO-01",
      designationId: "d-2",
      designation: "Academic Coordinator",
      shiftTemplateId: "80000000-0000-4000-8000-000000000001",
      shiftName: "Standard school day",
      staffCode: "ARO-008",
      fullName: "Syed Hussain",
      staffType: "management",
      workEmail: "hussain@principaldesk.demo",
      phone: "+92 300 1000008",
      employmentStatus: "active",
      joinedOn: "2023-02-10",
      exitedOn: null,
      baseSalaryPaisa: 9600000,
      employmentType: "permanent",
      contractStartsOn: "2025-01-01",
      updatedAt: new Date().toISOString()
    },
    {
      id: "50000000-0000-4000-8000-000000000005",
      version: 1,
      branchId: "20000000-0000-4000-8000-000000000002",
      branchName: "Fatima Campus",
      branchCode: "FAT-02",
      designationId: "d-3",
      designation: "Science Teacher",
      shiftTemplateId: "80000000-0000-4000-8000-000000000002",
      shiftName: "Fatima campus day",
      staffCode: "FAT-017",
      fullName: "Abdullah",
      staffType: "teacher",
      workEmail: null,
      phone: "+92 300 1000017",
      employmentStatus: "on_leave",
      joinedOn: "2024-04-15",
      exitedOn: null,
      baseSalaryPaisa: 6800000,
      employmentType: "permanent",
      contractStartsOn: "2024-04-15",
      updatedAt: new Date().toISOString()
    },
    {
      id: "50000000-0000-4000-8000-000000000006",
      version: 1,
      branchId: "20000000-0000-4000-8000-000000000002",
      branchName: "Fatima Campus",
      branchCode: "FAT-02",
      designationId: "d-4",
      designation: "Administration Officer",
      shiftTemplateId: "80000000-0000-4000-8000-000000000002",
      shiftName: "Fatima campus day",
      staffCode: "FAT-006",
      fullName: "Ayesha",
      staffType: "administration",
      workEmail: "ayesha@principaldesk.demo",
      phone: null,
      employmentStatus: "active",
      joinedOn: "2025-01-05",
      exitedOn: null,
      baseSalaryPaisa: 5800000,
      employmentType: "permanent",
      contractStartsOn: "2025-01-05",
      updatedAt: new Date().toISOString()
    }
  ],
  designations: [
    { id: "d-1", name: "Mathematics Teacher" },
    { id: "d-2", name: "Academic Coordinator" },
    { id: "d-3", name: "Science Teacher" },
    { id: "d-4", name: "Administration Officer" }
  ],
  shifts: [
    {
      id: "80000000-0000-4000-8000-000000000001",
      name: "Standard school day",
      branchId: null
    },
    {
      id: "80000000-0000-4000-8000-000000000002",
      name: "Fatima campus day",
      branchId: "20000000-0000-4000-8000-000000000002"
    }
  ],
  updatedAt: new Date().toISOString()
};

type AttendanceOverride = Pick<
  StaffTodayStatus,
  "status" | "firstCheckIn" | "lastCheckOut" | "exceptionCount" | "payrollImpacting"
>;

function readSession(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const value = window.sessionStorage.getItem(key);
    return value ? (JSON.parse(value) as unknown) : null;
  } catch {
    return null;
  }
}

function writeSession(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(key, JSON.stringify(value));
}

export function getPilotPeopleDirectory(): PeopleDirectorySnapshot {
  const stored = readSession(PEOPLE_KEY) as PeopleDirectorySnapshot | null;
  return structuredClone(stored ?? initialPeople);
}

export function persistPilotPeopleDirectory(
  snapshot: PeopleDirectorySnapshot
): PeopleDirectorySnapshot {
  writeSession(PEOPLE_KEY, snapshot);
  return snapshot;
}

function getAttendanceOverrides(): Record<string, AttendanceOverride> {
  return (readSession(ATTENDANCE_KEY) as Record<string, AttendanceOverride> | null) ?? {};
}

export function recordPilotAttendanceEvent(
  staffId: string,
  eventType: "check_in" | "check_out",
  occurredAt: string
) {
  const overrides = getAttendanceOverrides();
  const current = overrides[staffId];
  overrides[staffId] = {
    status: eventType === "check_in" ? "present" : (current?.status ?? "present"),
    firstCheckIn: eventType === "check_in" ? occurredAt : (current?.firstCheckIn ?? occurredAt),
    lastCheckOut: eventType === "check_out" ? occurredAt : (current?.lastCheckOut ?? null),
    exceptionCount: 0,
    payrollImpacting: false
  };
  writeSession(ATTENDANCE_KEY, overrides);
}

function currentPeople(branchId: string): StaffDirectoryPerson[] {
  return getPilotPeopleDirectory().people.filter(
    (person) =>
      person.branchId === branchId &&
      person.employmentStatus !== "exited" &&
      person.employmentStatus !== "archived"
  );
}

function attendanceStatus(
  person: StaffDirectoryPerson,
  base: Map<string, StaffTodayStatus>
): StaffTodayStatus {
  const overrides = getAttendanceOverrides();
  const known = base.get(person.id);
  const override = overrides[person.id];
  return {
    id: person.id,
    fullName: person.fullName,
    staffCode: person.staffCode,
    roleLabel: person.designation,
    status:
      person.employmentStatus === "on_leave"
        ? "on_leave"
        : (override?.status ?? known?.status ?? "expected"),
    firstCheckIn: override?.firstCheckIn ?? known?.firstCheckIn ?? null,
    lastCheckOut: override?.lastCheckOut ?? known?.lastCheckOut ?? null,
    exceptionCount: override?.exceptionCount ?? known?.exceptionCount ?? 0,
    payrollImpacting: override?.payrollImpacting ?? known?.payrollImpacting ?? false
  };
}

export function getCoherentPilotTodayWorkspace(branchId: string): TodayWorkspace {
  const base = getPilotTodayWorkspace();
  const baseById = new Map(base.staff.map((person) => [person.id, person]));
  const staff = currentPeople(branchId).map((person) => attendanceStatus(person, baseById));
  const present = staff.filter((person) =>
    ["present", "late_within_grace", "late_beyond_grace"].includes(person.status)
  ).length;
  const late = staff.filter((person) => person.status.startsWith("late")).length;
  const absent = staff.filter((person) =>
    ["absent", "missing_check_in"].includes(person.status)
  ).length;
  const onLeave = staff.filter((person) => person.status === "on_leave").length;
  const names = new Set(staff.map((person) => person.fullName));
  const attention = base.attention.filter((item) => !item.staffName || names.has(item.staffName));

  return {
    ...base,
    summary: {
      ...base.summary,
      expected: staff.length,
      present,
      late,
      absent,
      onLeave,
      missingCheckIn: staff.filter((person) => person.status === "missing_check_in").length,
      payrollBlocking: attention.filter((item) => item.payrollImpacting).length,
      pendingLeave: attention.filter((item) => item.kind === "leave_begins_today").length,
      openCorrections: attention.filter((item) => item.kind === "correction_request").length,
      lastUpdatedAt: new Date().toISOString()
    },
    staff,
    attention
  };
}

export function getCoherentPilotAttendanceSnapshot(branchId: string): OperationsSnapshot {
  const baseToday = getPilotTodayWorkspace();
  const baseById = new Map(baseToday.staff.map((person) => [person.id, person]));
  const staff = currentPeople(branchId).map((person) => attendanceStatus(person, baseById));
  const present = staff.filter((person) =>
    ["present", "late_within_grace", "late_beyond_grace"].includes(person.status)
  ).length;
  const needsReview = staff.filter(
    (person) => person.exceptionCount > 0 || person.payrollImpacting
  ).length;

  return {
    metrics: [
      {
        label: "Expected",
        value: String(staff.length),
        detail: "Current campus team",
        tone: "neutral"
      },
      { label: "Present", value: String(present), detail: "Verified today", tone: "positive" },
      {
        label: "Needs review",
        value: String(needsReview),
        detail: "Actionable exceptions",
        tone: needsReview > 0 ? "warning" : "positive"
      }
    ],
    records: staff.map((person) => ({
      id: person.id,
      title: person.fullName,
      description: `${person.staffCode} · ${person.roleLabel}`,
      status: person.status,
      tone:
        person.payrollImpacting || person.status === "missing_check_in"
          ? "danger"
          : ["present", "on_leave"].includes(person.status)
            ? "positive"
            : person.status.startsWith("late")
              ? "warning"
              : "neutral",
      metadata: [
        {
          label: person.firstCheckIn ? "First in" : "Schedule",
          value: person.firstCheckIn
            ? new Date(person.firstCheckIn).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit"
              })
            : "08:30 to 16:00"
        },
        { label: "Source", value: person.firstCheckIn ? "Recorded" : "No event" },
        { label: "Payroll", value: person.payrollImpacting ? "Blocking" : "Clear" }
      ]
    })),
    updatedAt: new Date().toISOString()
  };
}
