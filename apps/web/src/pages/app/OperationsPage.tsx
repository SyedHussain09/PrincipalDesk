import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  ClipboardCheck,
  FileBarChart2,
  FileSpreadsheet,
  Fingerprint,
  Info,
  Landmark,
  ListChecks,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  UsersRound
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Button, StatusBadge } from "@nizamhq/ui";
import {
  fetchOperationsSnapshot,
  fetchLeaveRequestOptions,
  fetchPayrollWorkspace,
  fetchSelfServiceHistory,
  fetchSelfServiceProfile,
  fetchSelfServiceRequests,
  fetchSelfServiceSnapshot,
  fetchTenantWorkspaceSettings,
  fetchWorkspaceSetupState,
  generateLatestPayrollDraft,
  getPilotOperationsSnapshot,
  getPilotSelfServiceSnapshot,
  onboardStaffMember,
  queueAttendanceEvent,
  decidePayrollAdjustment,
  recordPayrollPayment,
  requestReportExport,
  reviewAttentionItem,
  submitAttendanceCapture,
  submitLeaveRequest,
  submitMissingPunchCorrection,
  transitionPayrollRun,
  updateTenantWorkspaceSettings,
  type PayrollRunState,
  type PayrollWorkspace,
  type OperationsModuleKey,
  type OperationsRecord,
  type OperationsSnapshot
} from "@nizamhq/data";
import { useAuth } from "../../app/providers/AuthProvider";
import { useWorkspace } from "../../app/providers/WorkspaceProvider";
import {
  getCoherentPilotAttendanceSnapshot,
  getPilotPeopleDirectory,
  recordPilotAttendanceEvent
} from "../../features/people/pilotPeople";
import { runtimeConfig } from "../../app/runtimeConfig";
import { ErrorState } from "../../components/ErrorState";
import { LoadingScreen } from "../../components/LoadingScreen";
import { CaptureDialog, type CaptureValues } from "../../features/operations/CaptureDialog";
import { AddStaffDialog, type AddStaffValues } from "../../features/operations/AddStaffDialog";
import { ModuleViewPanel } from "../../features/operations/ModuleViewPanel";
import { OrganizationSettingsPanel } from "../../features/operations/OrganizationSettingsPanel";
import { OperationsTable } from "../../features/operations/OperationsTable";
import {
  PayrollControlPanel,
  type PayrollControlData,
  type PayrollPaymentValues
} from "../../features/operations/PayrollControlPanel";
import {
  ReportCatalogue,
  type OperationsReportKey
} from "../../features/operations/ReportCatalogue";
import {
  LeaveRequestPanel,
  SelfProfilePanel,
  type LeaveRequestValues
} from "../../features/operations/SelfServicePanels";
import { WorkspaceLaunchpad } from "../../features/operations/WorkspaceLaunchpad";

type ModulePresentation = {
  eyebrow: string;
  title: string;
  description: string;
  action: string;
  tabs: readonly { label: string; to: string }[];
};

type OperationsNotice = {
  message: string;
  tone: "success" | "error" | "info";
};

function moduleViewReplacesRecords(
  module: OperationsModuleKey,
  pathname: string,
  view: string | null
) {
  return (
    (module === "people" && view === "contracts") ||
    (module === "governance" && pathname === "/app/reports") ||
    (module === "calendar" && pathname.endsWith("/shifts")) ||
    module === "payroll" ||
    module === "administration" ||
    pathname === "/me/profile"
  );
}

const presentations: Record<OperationsModuleKey, ModulePresentation> = {
  attendance: {
    eyebrow: "Module 2 · Smart Attendance",
    title: "Attendance",
    description: "Capture append-only events, verify their source, and understand the derived day.",
    action: "Record event",
    tabs: [
      { label: "Overview", to: "/app/attendance" },
      { label: "Live", to: "/app/attendance/live" }
    ]
  },
  exceptions: {
    eyebrow: "Module 3 · Exceptions and Leave",
    title: "Attention inbox",
    description: "Review evidence, make a documented decision, and recalculate affected records.",
    action: "Review priority case",
    tabs: [
      { label: "Exceptions", to: "/app/exceptions" },
      { label: "Leave", to: "/app/leave" },
      { label: "My requests", to: "/me/requests" }
    ]
  },
  calendar: {
    eyebrow: "Module 4 · Calendar and Policy Engine",
    title: "Calendar and policy",
    description: "Effective-dated schedules and policies with a safe simulator before activation.",
    action: "Run policy simulator",
    tabs: [{ label: "Calendar", to: "/app/calendar" }]
  },
  people: {
    eyebrow: "Module 6 · People and Contract Vault",
    title: "People",
    description:
      "Employment records, effective contracts, salary components, and private documents.",
    action: "Add staff member",
    tabs: [{ label: "Directory", to: "/app/people" }]
  },
  payroll: {
    eyebrow: "Module 5 · Payroll Control",
    title: "Payroll",
    description:
      "Move a persisted PKR run through review, approval, lock, and recorded payment evidence.",
    action: "Generate draft",
    tabs: [
      { label: "Run control", to: "/app/payroll" },
      { label: "Adjustments", to: "/app/payroll?view=adjustments" },
      { label: "Payment evidence", to: "/app/payroll?view=payments" }
    ]
  },
  governance: {
    eyebrow: "Module 7 · Audit, Reports and Self-Service",
    title: "Reports and audit",
    description: "Private exports, accountable change history, payslips, and staff-owned requests.",
    action: "Export audit CSV",
    tabs: [
      { label: "Reports", to: "/app/reports" },
      { label: "Audit", to: "/app/audit" },
      { label: "Self-service", to: "/me/today" }
    ]
  },
  administration: {
    eyebrow: "Supporting capability · Administration",
    title: "Tenant settings",
    description:
      "Branches, roles, notification adapters, subscription visibility, and controlled support.",
    action: "Organization settings",
    tabs: [{ label: "Overview", to: "/app/settings" }]
  }
};

const moduleIcons = {
  attendance: ClipboardCheck,
  exceptions: ListChecks,
  calendar: CalendarClock,
  people: UsersRound,
  payroll: Landmark,
  governance: FileBarChart2,
  administration: SlidersHorizontal
} satisfies Record<OperationsModuleKey, typeof ClipboardCheck>;

function downloadPilotReport(reportKey: OperationsReportKey) {
  const labels: Record<OperationsReportKey, string> = {
    daily_attendance: "Daily attendance",
    payroll_summary: "Payroll summary",
    leave: "Leave register",
    audit: "Audit activity"
  };
  const content = `report,generated_at,scope\n${labels[reportKey]},${new Date().toISOString()},Guided pilot\n`;
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `principaldesk-pilot-${reportKey.replaceAll("_", "-")}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function mapPayrollWorkspace(workspace: PayrollWorkspace): PayrollControlData {
  return {
    run: workspace.run
      ? {
          id: workspace.run.id,
          label: workspace.run.label,
          period: `${workspace.run.startsOn || "Not scheduled"} to ${workspace.run.endsOn || "Not scheduled"}`,
          state: workspace.run.state,
          isStale: workspace.run.isStale,
          grossPaisa: workspace.run.grossPaisa,
          deductionsPaisa: workspace.run.deductionsPaisa,
          netPaisa: workspace.run.netPaisa,
          staffCount: workspace.run.staffCount
        }
      : null,
    adjustments: workspace.adjustments.map((adjustment) => ({
      id: adjustment.id,
      label: `${adjustment.staffName} · ${adjustment.label}`,
      kind: adjustment.kind,
      amountPaisa: adjustment.amountPaisa,
      state: adjustment.state,
      explanation: adjustment.explanation
    })),
    payments: workspace.payments.map((payment) => ({
      id: payment.id,
      amountPaisa: payment.amountPaisa,
      method: payment.method,
      reference: payment.paymentReference,
      paidAt: payment.paidAt,
      state: payment.state
    }))
  };
}

function getPilotPayrollWorkspace(): PayrollWorkspace {
  const snapshot = getPilotOperationsSnapshot("payroll");
  const current = snapshot.records[0];
  return {
    run: current
      ? {
          id: current.id,
          state: "draft",
          isStale: false,
          label: current.title,
          startsOn: "2026-07-01",
          endsOn: "2026-07-31",
          grossPaisa: 248_400_000,
          deductionsPaisa: 0,
          netPaisa: 248_400_000,
          staffCount: 24,
          generatedAt: new Date().toISOString()
        }
      : null,
    items: [],
    adjustments: current
      ? [
          {
            id: "72000000-0000-4000-8000-000000000001",
            payrollItemId: "73000000-0000-4000-8000-000000000001",
            staffId: "50000000-0000-4000-8000-000000000001",
            staffName: "Falak Iftikhar",
            kind: "deduction",
            label: "Attendance review",
            amountPaisa: 385_000,
            state: "proposed",
            explanation: "One unresolved attendance day requires a principal decision.",
            decisionNote: null
          }
        ]
      : [],
    payments: []
  };
}

function localDateTimeToIso(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("invalid_event_time");
  return date.toISOString();
}

function formatEvidenceValue(label: string, value: string): string {
  if (!["First in", "Last out"].includes(label) || value === "Not recorded") return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function isUnlinkedSelfServiceError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return /^self_service_profile:(42501|P0002):self_service_profile_(required|not_found)\b/.test(
    error.message
  );
}

function workflowTone(status: string): OperationsRecord["tone"] {
  if (["approved", "paid", "present", "active", "verified"].includes(status)) return "positive";
  if (["rejected", "missing_check_in", "missing_check_out", "failed"].includes(status))
    return "danger";
  if (["submitted", "needs_information", "pending", "draft", "review"].includes(status))
    return "warning";
  if (["on_leave", "locked", "recorded"].includes(status)) return "info";
  return "neutral";
}

function attentionCapability(record: OperationsRecord): "attendance.correct" | "leave.review" {
  const priority =
    record.metadata.find((item) => item.label === "Priority")?.value.toLowerCase() ??
    `${record.title} ${record.description}`.toLowerCase();
  return priority.includes("leave") ? "leave.review" : "attendance.correct";
}

export default function OperationsPage({ module }: { module: OperationsModuleKey }) {
  const { pathname, search } = useLocation();
  const isSelfService = pathname.startsWith("/me/");
  const navigate = useNavigate();
  const params = useParams();
  const queryClient = useQueryClient();
  const { context, pilotMode, supabase } = useAuth();
  const { tenantId, tenantName, branchId, branches, hasCapability } = useWorkspace();
  const presentation = presentations[module];
  const Icon = moduleIcons[module];
  const [selectedId, setSelectedId] = useState<string | null>(
    params.id ?? params.staffId ?? params.period ?? null
  );
  const [captureOpen, setCaptureOpen] = useState(false);
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [leaveRequestOpen, setLeaveRequestOpen] = useState(false);
  const [pilotPersonalRecords, setPilotPersonalRecords] = useState<OperationsRecord[]>([]);
  const [notice, setNotice] = useState<OperationsNotice | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const queryKey = [
    "operations",
    module,
    isSelfService ? pathname : "workspace",
    tenantId,
    branchId
  ];
  const view = new URLSearchParams(search).get("view");
  const showNotice = (message: string, tone: OperationsNotice["tone"] = "success") =>
    setNotice({ message, tone });
  const membership = context?.memberships[0] ?? null;
  const tenantWideScope = pilotMode || (membership?.branchIds.length ?? 0) === 0;
  const payrollScopeBlocked = !isSelfService && module === "payroll" && !tenantWideScope;
  const canManageStaff = hasCapability("staff.manage") && hasCapability("contracts.manage");
  const canCaptureAttendance =
    hasCapability("attendance.capture") || hasCapability("attendance.correct");
  const canReviewAttention =
    pathname === "/app/leave"
      ? hasCapability("leave.review")
      : hasCapability("attendance.correct") || hasCapability("leave.review");
  const canPreparePayroll = tenantWideScope && hasCapability("payroll.prepare");
  const canApprovePayroll = tenantWideScope && hasCapability("payroll.approve");
  const canLockPayroll = tenantWideScope && hasCapability("payroll.lock");
  const canMarkPayrollPaid = tenantWideScope && hasCapability("payroll.mark_paid");
  const canExportReports = hasCapability("reports.export");
  const allowedReportKeys: OperationsReportKey[] = canExportReports
    ? [
        ...(hasCapability("attendance.read") ? (["daily_attendance"] as const) : []),
        ...(hasCapability("leave.review") ? (["leave"] as const) : []),
        ...(tenantWideScope && hasCapability("payroll.read") ? (["payroll_summary"] as const) : []),
        ...(tenantWideScope && hasCapability("audit.read") ? (["audit"] as const) : [])
      ]
    : [];
  const canExportAudit = allowedReportKeys.includes("audit");

  useEffect(() => {
    if (
      isSelfService &&
      pathname === "/me/requests" &&
      new URLSearchParams(search).get("compose") === "correction"
    ) {
      setRequestOpen(true);
    }
  }, [isSelfService, pathname, search]);

  useEffect(() => {
    if (
      !isSelfService &&
      module === "people" &&
      new URLSearchParams(search).get("compose") === "staff"
    ) {
      setAddStaffOpen(canManageStaff);
    }
  }, [canManageStaff, isSelfService, module, search]);

  const snapshotQuery = useQuery({
    queryKey,
    enabled: Boolean(!payrollScopeBlocked && tenantId && branchId && (pilotMode || supabase)),
    queryFn: () => {
      if (!branchId) throw new Error("workspace_not_ready");
      if (pilotMode)
        return Promise.resolve(
          isSelfService
            ? getPilotSelfServiceSnapshot()
            : module === "attendance"
              ? getCoherentPilotAttendanceSnapshot(branchId)
              : getPilotOperationsSnapshot(module)
        );
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      if (isSelfService && pathname === "/me/profile") {
        return Promise.resolve({ metrics: [], records: [], updatedAt: new Date().toISOString() });
      }
      if (isSelfService) return fetchSelfServiceSnapshot(supabase, tenantId);
      return fetchOperationsSnapshot(supabase, module, tenantId, branchId);
    }
  });

  const setupQuery = useQuery({
    queryKey: ["workspace-setup", tenantId, branchId],
    enabled: Boolean(
      !isSelfService && !payrollScopeBlocked && tenantId && branchId && (pilotMode || supabase)
    ),
    queryFn: () => {
      if (pilotMode) {
        const people = getPilotPeopleDirectory().people.filter(
          (person) =>
            person.branchId === branchId &&
            person.employmentStatus !== "exited" &&
            person.employmentStatus !== "archived"
        );
        return Promise.resolve({
          branchReady: true,
          staffCount: people.length,
          contractedStaffCount: people.filter((person) => person.baseSalaryPaisa !== null).length,
          shiftCount: 2,
          activePolicyCount: 1,
          openPayrollPeriodCount: 1
        });
      }
      if (!supabase || !tenantId || !branchId) throw new Error("workspace_not_ready");
      return fetchWorkspaceSetupState(supabase, tenantId, branchId);
    }
  });

  const selfProfileQuery = useQuery({
    queryKey: ["self-service-profile", tenantId],
    enabled: Boolean(isSelfService && !pilotMode && supabase && tenantId),
    queryFn: async () => {
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      try {
        return await fetchSelfServiceProfile(supabase, tenantId);
      } catch (error) {
        if (isUnlinkedSelfServiceError(error)) return null;
        throw error;
      }
    }
  });

  const selfRequestsQuery = useQuery({
    queryKey: ["self-service-requests", tenantId],
    enabled: Boolean(isSelfService && !pilotMode && supabase && tenantId),
    queryFn: () => {
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      return fetchSelfServiceRequests(supabase, tenantId);
    }
  });

  const selfHistoryQuery = useQuery({
    queryKey: ["self-service-history", tenantId],
    enabled: Boolean(isSelfService && !pilotMode && supabase && tenantId),
    queryFn: () => {
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      return fetchSelfServiceHistory(supabase, tenantId);
    }
  });

  const leaveOptionsQuery = useQuery({
    queryKey: ["leave-request-options", tenantId],
    enabled: Boolean(
      isSelfService && pathname === "/me/leave" && tenantId && (pilotMode || supabase)
    ),
    queryFn: () => {
      if (pilotMode) {
        return Promise.resolve({
          staffId: "30000000-0000-4000-8000-000000000001",
          year: new Date().getFullYear(),
          leaveTypes: [
            {
              id: "c2000000-0000-4000-8000-000000000001",
              name: "Annual leave",
              isPaid: true,
              allowsHalfDay: true,
              requiresAttachment: false,
              annualAllowanceDays: 18,
              availableDays: 14
            }
          ]
        });
      }
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      return fetchLeaveRequestOptions(supabase, tenantId);
    }
  });

  const settingsQuery = useQuery({
    queryKey: ["tenant-workspace-settings", tenantId],
    enabled: Boolean(
      module === "administration" &&
      pathname === "/app/settings" &&
      tenantId &&
      (pilotMode || supabase)
    ),
    queryFn: () => {
      if (pilotMode) {
        return Promise.resolve({
          tenantId: tenantId ?? "",
          version: 1,
          timezone: "Asia/Karachi",
          locale: "en-PK",
          attendanceDayCloseTime: "23:30:00",
          payrollDay: 25,
          enabledLocales: ["en", "ur"],
          dateFormat: "dd MMM yyyy" as const,
          supportEmail: null,
          notificationPreferences: { attendance: true, leave: true, payroll: true },
          updatedAt: new Date().toISOString()
        });
      }
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      return fetchTenantWorkspaceSettings(supabase, tenantId);
    }
  });

  const payrollWorkspaceQuery = useQuery({
    queryKey: ["payroll-workspace", tenantId],
    enabled: Boolean(
      !isSelfService &&
      module === "payroll" &&
      !payrollScopeBlocked &&
      tenantId &&
      (pilotMode || supabase)
    ),
    queryFn: () => {
      if (pilotMode) return Promise.resolve(getPilotPayrollWorkspace());
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      return fetchPayrollWorkspace(supabase, tenantId);
    }
  });

  useEffect(() => {
    if (pilotMode || module !== "attendance" || !supabase || !tenantId || !branchId) return;
    const refreshRoster = () => {
      void queryClient.invalidateQueries({
        queryKey: ["operations", "attendance", tenantId, branchId]
      });
      void queryClient.invalidateQueries({ queryKey: ["workspace-setup", tenantId, branchId] });
    };
    const channel = supabase
      .channel(`attendance_roster:${tenantId}:${branchId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "staff",
          filter: `tenant_id=eq.${tenantId}`
        },
        refreshRoster
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "staff_shift_assignments",
          filter: `tenant_id=eq.${tenantId}`
        },
        refreshRoster
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [branchId, module, pilotMode, queryClient, supabase, tenantId]);

  const addStaff = useMutation({
    mutationFn: async (values: AddStaffValues) => {
      if (!canManageStaff) throw new Error("staff_manage_required");
      if (!supabase || !tenantId || !branchId) throw new Error("workspace_not_ready");
      return onboardStaffMember(supabase, {
        tenantId,
        branchId,
        fullName: values.fullName,
        staffCode: values.staffCode,
        roleLabel: values.roleLabel,
        joinedOn: values.joinedOn,
        baseSalaryPkr: Number(values.baseSalaryPkr),
        workEmail: values.workEmail,
        phone: values.phone
      });
    },
    onSuccess: (staff) => {
      setAddStaffOpen(false);
      showNotice(
        `${staff.fullName} was created with a contract and shift. Attendance is ready to use.`
      );
      void queryClient.invalidateQueries({ queryKey: ["operations"] });
      void queryClient.invalidateQueries({ queryKey: ["workspace-setup"] });
      if (module === "people" && new URLSearchParams(search).get("compose") === "staff") {
        void navigate("/app/people", { replace: true });
      }
    },
    onError: (error) => {
      const duplicate = error instanceof Error && error.message.includes("23505");
      showNotice(
        duplicate
          ? "That staff code or work email is already in use. Choose a unique value and retry."
          : "The staff member was not created. Nothing was changed; verify your access and the entered details.",
        "error"
      );
    }
  });

  const payrollDraft = useMutation({
    mutationFn: async () => {
      if (!canPreparePayroll) throw new Error("payroll_prepare_required");
      if (pilotMode) return;
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      await generateLatestPayrollDraft(supabase, tenantId);
    },
    onSuccess: () => {
      showNotice(
        "Payroll draft generated from the current contracts, policy, and attendance evidence."
      );
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: ["payroll-workspace", tenantId] });
    },
    onError: () =>
      showNotice(
        "The payroll draft was not generated. Check the open period, contracted staff, and your access.",
        "error"
      )
  });

  const reportExport = useMutation({
    mutationFn: async (reportKey: OperationsReportKey) => {
      if (!allowedReportKeys.includes(reportKey)) throw new Error("report_not_allowed");
      if (pilotMode) {
        downloadPilotReport(reportKey);
        return null;
      }
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      const filters =
        ["daily_attendance", "leave"].includes(reportKey) && branchId ? { branchId } : {};
      return requestReportExport(
        supabase,
        tenantId,
        reportKey,
        "csv",
        runtimeConfig.supabase,
        filters
      );
    },
    onSuccess: (result, reportKey) => {
      if (result?.downloadUrl) {
        const anchor = document.createElement("a");
        anchor.href = result.downloadUrl;
        anchor.download = result.filename;
        anchor.rel = "noopener";
        anchor.click();
        showNotice(
          `${result.filename} is ready with ${result.rowCount} row${result.rowCount === 1 ? "" : "s"}.`
        );
      } else {
        showNotice(`${reportKey.replaceAll("_", " ")} CSV downloaded from the guided pilot.`);
      }
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: () =>
      showNotice(
        "The report could not be generated. Nothing was downloaded; verify report access and retry.",
        "error"
      )
  });

  const capture = useMutation({
    mutationFn: async (values: CaptureValues) => {
      if (!canCaptureAttendance) throw new Error("attendance_capture_required");
      if (!tenantId || !branchId) throw new Error("workspace_not_ready");
      const occurredAt = localDateTimeToIso(values.occurredAt);
      const idempotencyKey = `manual:${crypto.randomUUID()}`;
      if (pilotMode) return { values, queued: false };
      if (!supabase) throw new Error("service_not_configured");
      if (!navigator.onLine) {
        await queueAttendanceEvent({
          tenantId,
          branchId,
          staffId: values.staffId,
          eventType: values.eventType,
          occurredAt,
          idempotencyKey
        });
        return { values, queued: true };
      }
      await submitAttendanceCapture(supabase, {
        tenantId,
        branchId,
        staffId: values.staffId,
        eventType: values.eventType,
        occurredAt,
        idempotencyKey,
        source: "manual"
      });
      return { values, queued: false };
    },
    onSuccess: (result) => {
      setCaptureOpen(false);
      showNotice(
        result.queued
          ? "Event queued securely on this device for idempotent sync."
          : "Event recorded. Attendance and exception status were recalculated."
      );
      if (pilotMode) {
        recordPilotAttendanceEvent(
          result.values.staffId,
          result.values.eventType,
          result.values.occurredAt
        );
        queryClient.setQueryData<OperationsSnapshot>(queryKey, (current) =>
          current
            ? {
                ...current,
                updatedAt: new Date().toISOString(),
                records: current.records.map((record) =>
                  record.id === result.values.staffId
                    ? {
                        ...record,
                        status: result.values.eventType === "check_in" ? "present" : record.status,
                        tone: result.values.eventType === "check_in" ? "positive" : record.tone,
                        metadata: [
                          {
                            label: result.values.eventType === "check_in" ? "First in" : "Last out",
                            value: new Date(result.values.occurredAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit"
                            })
                          },
                          ...record.metadata.slice(1)
                        ]
                      }
                    : record
                )
              }
            : current
        );
        void queryClient.invalidateQueries({ queryKey: ["today-workspace"] });
      } else {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
    onError: () =>
      showNotice(
        "Attendance was not recorded. The source event remains unchanged; retry after checking access and time.",
        "error"
      )
  });

  const review = useMutation({
    mutationFn: async (input: {
      id: string;
      decision: "approved" | "rejected" | "needs_information";
    }) => {
      const record = snapshotQuery.data?.records.find((item) => item.id === input.id);
      if (!record || !hasCapability(attentionCapability(record))) {
        throw new Error("review_capability_required");
      }
      if (pilotMode) return input;
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      await reviewAttentionItem(supabase, {
        tenantId,
        itemId: input.id,
        decision: input.decision,
        note: "Reviewed from the management attention workspace with source evidence visible."
      });
      return input;
    },
    onSuccess: (result) => {
      showNotice(
        result.decision === "approved"
          ? "Decision approved. Affected attendance and payroll freshness were recalculated."
          : result.decision === "rejected"
            ? "Request rejected with an auditable decision event."
            : "Clarification requested from the staff member."
      );
      queryClient.setQueryData<OperationsSnapshot>(queryKey, (current) =>
        current
          ? {
              ...current,
              records: current.records.filter((record) => record.id !== result.id),
              metrics: current.metrics.map((metric, index) =>
                index === 0
                  ? { ...metric, value: String(Math.max(0, Number(metric.value) - 1)) }
                  : metric
              ),
              updatedAt: new Date().toISOString()
            }
          : current
      );
      setSelectedId(null);
    },
    onError: () =>
      showNotice(
        "The review was not saved. Nothing was changed; verify the case state and retry.",
        "error"
      )
  });

  const selfRequest = useMutation({
    mutationFn: async (input: {
      attendanceDayId: string;
      occurredAt: string;
      reason: string;
      kind: "add_check_in" | "add_check_out";
    }) => {
      if (pilotMode) return;
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      await submitMissingPunchCorrection(supabase, {
        tenantId,
        attendanceDayId: input.attendanceDayId,
        occurredAt: localDateTimeToIso(input.occurredAt),
        reason: input.reason,
        kind: input.kind
      });
    },
    onSuccess: (_result, input) => {
      setRequestOpen(false);
      showNotice(
        "Correction request submitted with the original day preserved for manager review."
      );
      if (pilotMode) {
        setPilotPersonalRecords((current) => [
          {
            id: crypto.randomUUID(),
            title:
              input.kind === "add_check_in"
                ? "Missing check-in correction"
                : "Missing check-out correction",
            description: input.reason,
            status: "submitted",
            tone: "warning",
            metadata: [
              { label: "Request", value: "Attendance correction" },
              { label: "Requested time", value: input.occurredAt },
              { label: "Visibility", value: "Only me and authorized managers" }
            ]
          },
          ...current
        ]);
      }
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: ["self-service-requests", tenantId] });
    },
    onError: () =>
      showNotice(
        "The correction request was not submitted. Select an attendance day and review the requested time.",
        "error"
      )
  });

  const leaveRequest = useMutation({
    mutationFn: async (input: LeaveRequestValues) => {
      if (pilotMode) return crypto.randomUUID();
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      return submitLeaveRequest(supabase, { tenantId, ...input });
    },
    onMutate: () => setFormError(null),
    onSuccess: (id, input) => {
      setLeaveRequestOpen(false);
      showNotice("Leave request submitted. It remains visible here while a manager reviews it.");
      if (pilotMode) {
        const option = leaveOptionsQuery.data?.leaveTypes.find(
          (leaveType) => leaveType.id === input.leaveTypeId
        );
        setPilotPersonalRecords((current) => [
          {
            id,
            title: `${input.startsOn} to ${input.endsOn}`,
            description: input.reason,
            status: "submitted",
            tone: "warning",
            metadata: [
              { label: "Request", value: option?.name ?? "Leave" },
              { label: "Duration", value: input.dayFraction === 0.5 ? "Half day" : "Full day" },
              { label: "Visibility", value: "Only me and authorized managers" }
            ]
          },
          ...current
        ]);
      }
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: ["self-service-requests", tenantId] });
      void queryClient.invalidateQueries({ queryKey: ["leave-request-options", tenantId] });
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "";
      setFormError(
        message.includes("overlapping_leave_request")
          ? "These dates overlap another active leave request. Review My requests and choose different dates."
          : message.includes("insufficient_leave_balance")
            ? "Your available leave balance does not cover these dates. Shorten the request or choose another leave type."
            : message.includes("leave_attachment_required")
              ? "This leave type requires a document and cannot be submitted from this form yet."
              : "The leave request was not submitted. Review the dates, leave type, and reason, then retry."
      );
    }
  });

  const settingsUpdate = useMutation({
    mutationFn: async (values: {
      attendanceDayCloseTime: string;
      dateFormat: string;
      enabledLocales: string[];
      payrollDay: number;
      supportEmail: string;
    }) => {
      const current = settingsQuery.data;
      if (!supabase || !tenantId || !current || pilotMode) throw new Error("settings_read_only");
      return updateTenantWorkspaceSettings(supabase, {
        tenantId,
        expectedVersion: current.version,
        timezone: current.timezone,
        locale: current.locale,
        attendanceDayCloseTime: values.attendanceDayCloseTime,
        payrollDay: values.payrollDay,
        enabledLocales: values.enabledLocales,
        dateFormat: values.dateFormat as "dd MMM yyyy" | "dd-MM-yyyy" | "yyyy-MM-dd",
        supportEmail: values.supportEmail || null,
        notificationPreferences: current.notificationPreferences,
        reason: "Updated from organization settings workspace"
      });
    },
    onMutate: () => setFormError(null),
    onSuccess: (settings) => {
      queryClient.setQueryData(["tenant-workspace-settings", tenantId], settings);
      showNotice("Organization settings saved with an auditable version change.");
    },
    onError: (error) => {
      const changed = error instanceof Error && error.message.includes("tenant_settings_changed");
      setFormError(
        changed
          ? "Settings changed in another session. Refresh this page before saving again."
          : "Organization settings were not saved. Review the values and your access, then retry."
      );
    }
  });

  const payrollTransition = useMutation({
    mutationFn: async (input: { runId: string; targetState: PayrollRunState }) => {
      const allowed =
        input.targetState === "review"
          ? canPreparePayroll
          : input.targetState === "approved"
            ? canApprovePayroll
            : input.targetState === "locked"
              ? canLockPayroll
              : false;
      if (!allowed) throw new Error("payroll_transition_capability_required");
      if (pilotMode) return input;
      if (!supabase) throw new Error("workspace_not_ready");
      await transitionPayrollRun(supabase, {
        ...input,
        note: `Moved to ${input.targetState} from the payroll control workspace`
      });
      return input;
    },
    onSuccess: (input) => {
      if (pilotMode) {
        queryClient.setQueryData<PayrollWorkspace>(["payroll-workspace", tenantId], (current) =>
          current?.run ? { ...current, run: { ...current.run, state: input.targetState } } : current
        );
      } else {
        void queryClient.invalidateQueries({ queryKey: ["payroll-workspace", tenantId] });
        void queryClient.invalidateQueries({ queryKey });
      }
      showNotice(
        `Payroll moved to ${input.targetState.replaceAll("_", " ")} with approval evidence recorded.`
      );
    },
    onError: () =>
      showNotice(
        "The payroll state did not change. Resolve stale data or proposed adjustments and retry.",
        "error"
      )
  });

  const payrollAdjustment = useMutation({
    mutationFn: async (input: { adjustmentId: string; decision: "approved" | "rejected" }) => {
      if (!canApprovePayroll) throw new Error("payroll_approve_required");
      if (pilotMode) return input;
      if (!supabase) throw new Error("workspace_not_ready");
      await decidePayrollAdjustment(supabase, {
        ...input,
        note: `${input.decision === "approved" ? "Approved" : "Rejected"} from payroll adjustment review`
      });
      return input;
    },
    onSuccess: (input) => {
      if (pilotMode) {
        queryClient.setQueryData<PayrollWorkspace>(["payroll-workspace", tenantId], (current) =>
          current
            ? {
                ...current,
                adjustments: current.adjustments.map((adjustment) =>
                  adjustment.id === input.adjustmentId
                    ? { ...adjustment, state: input.decision }
                    : adjustment
                )
              }
            : current
        );
      } else {
        void queryClient.invalidateQueries({ queryKey: ["payroll-workspace", tenantId] });
        void queryClient.invalidateQueries({ queryKey });
      }
      showNotice(
        `Payroll adjustment ${input.decision}; its explanation and decision note were retained.`
      );
    },
    onError: () =>
      showNotice("The adjustment decision was not saved. Refresh the run and retry.", "error")
  });

  const payrollPayment = useMutation({
    mutationFn: async (input: { runId: string; values: PayrollPaymentValues }) => {
      if (!canMarkPayrollPaid) throw new Error("payroll_mark_paid_required");
      if (pilotMode) return input;
      if (!supabase) throw new Error("workspace_not_ready");
      await recordPayrollPayment(supabase, { runId: input.runId, ...input.values });
      return input;
    },
    onSuccess: (input) => {
      if (pilotMode) {
        queryClient.setQueryData<PayrollWorkspace>(["payroll-workspace", tenantId], (current) =>
          current?.run
            ? {
                ...current,
                run: { ...current.run, state: "paid" },
                payments: [
                  {
                    id: crypto.randomUUID(),
                    payrollItemId: "pilot-full-run",
                    amountPaisa: current.run.netPaisa,
                    method: input.values.method,
                    paymentReference: input.values.paymentReference,
                    paidAt: input.values.paidAt,
                    state: "recorded"
                  },
                  ...current.payments
                ]
              }
            : current
        );
      } else {
        void queryClient.invalidateQueries({ queryKey: ["payroll-workspace", tenantId] });
        void queryClient.invalidateQueries({ queryKey });
      }
      showNotice("Payment evidence recorded. PrincipalDesk did not move money.");
    },
    onError: () =>
      showNotice(
        "Payment evidence was not recorded. Confirm the run is locked and the reference is unique.",
        "error"
      )
  });

  const snapshot = snapshotQuery.data;
  const selfHistoryRecords = useMemo<OperationsRecord[]>(() => {
    if (pilotMode) {
      return (snapshot?.records ?? []).filter((record) =>
        record.description.toLowerCase().includes("attendance")
      );
    }
    return (selfHistoryQuery.data ?? []).map((entry) => ({
      id: entry.id,
      title: entry.localDate,
      description: "My attendance day",
      status: entry.status,
      tone: workflowTone(entry.status),
      metadata: [
        {
          label: "First in",
          value: formatEvidenceValue("First in", entry.firstCheckIn ?? "Not recorded")
        },
        {
          label: "Last out",
          value: formatEvidenceValue("Last out", entry.lastCheckOut ?? "Not recorded")
        },
        { label: "Worked", value: `${entry.workedMinutes} minutes` },
        { label: "Late", value: `${entry.lateMinutes} minutes` }
      ]
    }));
  }, [pilotMode, selfHistoryQuery.data, snapshot]);

  const selfRequestRecords = useMemo<OperationsRecord[]>(() => {
    if (pilotMode) {
      const seeded = (snapshot?.records ?? []).filter((record) =>
        record.metadata.some((item) => item.label === "Request")
      );
      return [...pilotPersonalRecords, ...seeded];
    }
    return (selfRequestsQuery.data ?? []).map((request) => ({
      id: request.id,
      title: request.title,
      description: request.detail,
      status: request.state,
      tone: workflowTone(request.state),
      metadata: [
        {
          label: "Request",
          value: request.kind === "leave" ? "Leave" : "Attendance correction"
        },
        { label: "Dates", value: `${request.startsOn} to ${request.endsOn}` },
        { label: "Updated", value: request.updatedAt }
      ]
    }));
  }, [pilotMode, pilotPersonalRecords, selfRequestsQuery.data, snapshot]);

  const visibleRecords = useMemo(() => {
    if (!snapshot) return [];
    if (pathname === "/app/leave") {
      return snapshot.records.filter(
        (record) => attentionCapability(record) === "leave.review" && hasCapability("leave.review")
      );
    }
    if (!isSelfService && module === "exceptions") {
      return snapshot.records.filter((record) => hasCapability(attentionCapability(record)));
    }
    if (pathname === "/me/payslips") {
      return snapshot.records.filter((record) =>
        record.description.toLowerCase().includes("payroll")
      );
    }
    if (pathname === "/me/leave") {
      return selfRequestRecords.filter((record) =>
        record.metadata.some(
          (item) => item.label === "Request" && item.value.toLowerCase().includes("leave")
        )
      );
    }
    if (pathname === "/me/today") return selfHistoryRecords.slice(0, 1);
    if (pathname === "/me/history") return selfHistoryRecords;
    if (pathname === "/me/requests") return selfRequestRecords;
    if (pathname === "/me/profile") return [];
    return snapshot.records;
  }, [
    hasCapability,
    isSelfService,
    module,
    pathname,
    selfHistoryRecords,
    selfRequestRecords,
    snapshot
  ]);

  const displayedMetrics = useMemo<OperationsSnapshot["metrics"]>(() => {
    if (!isSelfService) return snapshot?.metrics ?? [];
    const openStates = ["submitted", "needs_information", "pending"];
    if (pathname === "/me/today") {
      const today = visibleRecords[0];
      return [
        {
          label: "Today",
          value: today?.status.replaceAll("_", " ") ?? "No record",
          detail: today?.title ?? "No attendance day",
          tone: today?.tone ?? "neutral"
        },
        {
          label: "First in",
          value: today?.metadata.find((item) => item.label === "First in")?.value ?? "—",
          detail: "Verified event",
          tone: "neutral"
        },
        {
          label: "Last out",
          value: today?.metadata.find((item) => item.label === "Last out")?.value ?? "—",
          detail: "Verified event",
          tone: "neutral"
        }
      ];
    }
    if (pathname === "/me/history") {
      return [
        {
          label: "Days shown",
          value: String(visibleRecords.length),
          detail: "Latest records",
          tone: "neutral"
        },
        {
          label: "Present",
          value: String(visibleRecords.filter((record) => record.status === "present").length),
          detail: "Verified attendance",
          tone: "positive"
        },
        {
          label: "Needs attention",
          value: String(visibleRecords.filter((record) => record.tone === "danger").length),
          detail: "Correction may be needed",
          tone: "warning"
        }
      ];
    }
    if (pathname === "/me/requests" || pathname === "/me/leave") {
      return [
        {
          label: "Requests",
          value: String(visibleRecords.length),
          detail: "Your records only",
          tone: "neutral"
        },
        {
          label: "Awaiting decision",
          value: String(
            visibleRecords.filter((record) => openStates.includes(record.status)).length
          ),
          detail: "Submitted to a manager",
          tone: "warning"
        },
        {
          label: "Approved",
          value: String(visibleRecords.filter((record) => record.status === "approved").length),
          detail: "Decision recorded",
          tone: "positive"
        }
      ];
    }
    return snapshot?.metrics ?? [];
  }, [isSelfService, pathname, snapshot?.metrics, visibleRecords]);
  const selected = useMemo(
    () => visibleRecords.find((record) => record.id === selectedId) ?? visibleRecords[0] ?? null,
    [selectedId, visibleRecords]
  );
  const selfRecordsPending =
    !pilotMode &&
    isSelfService &&
    (["/me/today", "/me/history"].includes(pathname)
      ? selfHistoryQuery.isPending
      : ["/me/requests", "/me/leave"].includes(pathname)
        ? selfRequestsQuery.isPending
        : false);
  const selfRecordsError =
    !pilotMode &&
    isSelfService &&
    (["/me/today", "/me/history"].includes(pathname)
      ? selfHistoryQuery.isError
      : ["/me/requests", "/me/leave"].includes(pathname)
        ? selfRequestsQuery.isError
        : false);
  const replacesRecords = moduleViewReplacesRecords(module, pathname, view);
  const emptyState = isSelfService
    ? {
        title: "No personal records yet",
        description:
          "Your attendance, approved leave, and payslips will appear here as your organization begins using PrincipalDesk."
      }
    : module === "attendance"
      ? {
          title: "Attendance starts with your staff directory",
          description:
            "Add the first staff member, then record a verified check-in or checkout from this workspace.",
          ...(canManageStaff
            ? {
                actionLabel: "Add staff member",
                onAction: () => void navigate("/app/people?compose=staff")
              }
            : {})
        }
      : module === "people"
        ? {
            title: "Build your staff directory",
            description:
              "Create the first staff record with its contract, designation, salary foundation, and standard shift.",
            ...(canManageStaff
              ? {
                  actionLabel: "Add first staff member",
                  onAction: () => setAddStaffOpen(true)
                }
              : {})
          }
        : module === "payroll"
          ? {
              title: "No payroll draft has been generated",
              description:
                (setupQuery.data?.staffCount ?? 0) > 0
                  ? "The current pay period is ready. Generate the first explainable payroll draft."
                  : "Add at least one contracted staff member before generating payroll.",
              ...((setupQuery.data?.staffCount ?? 0) > 0 && canPreparePayroll
                ? {
                    actionLabel: "Generate payroll draft",
                    onAction: () => payrollDraft.mutate()
                  }
                : (setupQuery.data?.staffCount ?? 0) === 0 && canManageStaff
                  ? {
                      actionLabel: "Add staff member",
                      onAction: () => void navigate("/app/people?compose=staff")
                    }
                  : {})
            }
          : module === "exceptions"
            ? {
                title: "No decisions need attention",
                description:
                  "This is a healthy state. Attendance and leave cases will appear here only when a documented decision is required."
              }
            : module === "calendar"
              ? {
                  title: "No policy records are visible",
                  description:
                    "Use the safe simulator to review attendance rules without changing live records.",
                  actionLabel: "Run policy simulator",
                  onAction: () => setSimulatorOpen(true)
                }
              : module === "governance"
                ? {
                    title: "No audit activity yet",
                    description:
                      "Accountable changes and private export activity will appear after your team begins operating."
                  }
                : {
                    title: "No organization settings are available",
                    description:
                      "Refresh after the organization settings record has been provisioned."
                  };

  const selfTabs = [
    { label: "Today", to: "/me/today" },
    { label: "History", to: "/me/history" },
    { label: "Requests", to: "/me/requests" },
    { label: "Leave", to: "/me/leave" },
    { label: "Payslips", to: "/me/payslips" },
    { label: "Profile", to: "/me/profile" }
  ];
  const selfHeadingByPath: Record<string, ModulePresentation> = {
    "/me/today": {
      ...presentation,
      eyebrow: "Staff self-service",
      title: "My day",
      description: "Your latest attendance status and verified first-in and last-out events.",
      action: "Report attendance issue",
      tabs: selfTabs
    },
    "/me/history": {
      ...presentation,
      eyebrow: "Staff self-service",
      title: "Attendance history",
      description: "Review your own dated attendance record before requesting a correction.",
      action: "Request correction",
      tabs: selfTabs
    },
    "/me/requests": {
      ...presentation,
      eyebrow: "Staff self-service",
      title: "My requests",
      description:
        "Track attendance corrections and leave requests with their current decision state.",
      action: "New correction",
      tabs: selfTabs
    },
    "/me/leave": {
      ...presentation,
      eyebrow: "Staff self-service",
      title: "My leave",
      description:
        "Request time away and follow every leave decision without contacting HR separately.",
      action: "Request leave",
      tabs: selfTabs
    },
    "/me/payslips": {
      ...presentation,
      eyebrow: "Staff self-service",
      title: "My payslips",
      description: "Your own payroll records only, protected by the signed-in staff identity.",
      action: "",
      tabs: selfTabs
    },
    "/me/profile": {
      ...presentation,
      eyebrow: "Account and access",
      title: "My profile",
      description:
        "Signed-in identity, access role, campus scope, and staff assignment when linked.",
      action: "",
      tabs: selfTabs
    }
  };
  const heading = isSelfService
    ? (selfHeadingByPath[pathname] ?? selfHeadingByPath["/me/today"] ?? presentation)
    : pathname === "/app/reports"
      ? {
          ...presentation,
          title: "Reports",
          description:
            "Download only the private operational reports available to your role and current scope.",
          action: ""
        }
      : pathname === "/app/audit"
        ? {
            ...presentation,
            title: "Audit activity",
            description: "Review accountable changes and export the organization-wide audit trail.",
            action: "Export audit CSV"
          }
        : pathname === "/app/leave"
          ? {
              ...presentation,
              title: "Leave requests",
              description:
                "Review the next visible leave request with its dates and recorded evidence.",
              action: "Review next leave request"
            }
          : presentation;
  const headerActionAllowed =
    isSelfService ||
    (module === "attendance" && canCaptureAttendance) ||
    (module === "exceptions" && canReviewAttention) ||
    module === "calendar" ||
    (module === "people" && canManageStaff) ||
    (module === "payroll" && canPreparePayroll) ||
    (module === "governance" && pathname === "/app/audit" && canExportAudit);

  function primaryAction() {
    if (isSelfService) {
      if (pathname === "/me/leave") {
        if (leaveOptionsQuery.isPending) {
          showNotice("Leave types are still loading. Try again in a moment.", "info");
          return;
        }
        if (leaveOptionsQuery.isError) {
          showNotice("Leave types could not be loaded. We are retrying now.", "error");
          void leaveOptionsQuery.refetch();
          return;
        }
        setFormError(null);
        setLeaveRequestOpen(true);
      } else if (pathname !== "/me/requests") {
        void navigate("/me/requests?compose=correction");
      } else {
        setRequestOpen(true);
      }
    } else if (module === "attendance") {
      if (canCaptureAttendance) setCaptureOpen(true);
      else showNotice("Your role can view attendance but cannot record events.", "error");
    } else if (module === "exceptions") {
      if (!canReviewAttention) {
        showNotice("Your role can view this inbox but cannot record decisions.", "error");
        return;
      }
      const first = visibleRecords.find((record) => hasCapability(attentionCapability(record)));
      if (first) {
        setSelectedId(first.id);
        if (pathname !== "/app/leave") void navigate(`/app/exceptions/${first.id}`);
      } else showNotice("There are no open cases to review.", "info");
    } else if (module === "calendar") setSimulatorOpen(true);
    else if (module === "people") {
      if (canManageStaff) setAddStaffOpen(true);
      else showNotice("Your role can view people but cannot create staff contracts.", "error");
    } else if (module === "payroll") {
      if (!canPreparePayroll) {
        showNotice("Your role can view payroll but cannot generate drafts.", "error");
      } else if ((setupQuery.data?.staffCount ?? 0) === 0) {
        void navigate("/app/people?compose=staff");
      } else payrollDraft.mutate();
    } else if (module === "governance") {
      if (pathname === "/app/audit" && canExportAudit) reportExport.mutate("audit");
      else showNotice("This report is not available to your current access scope.", "error");
    } else void navigate("/app/settings");
  }

  if (payrollScopeBlocked) {
    return (
      <main className="workspace-main operations-page">
        <header className="operations-header">
          <div className="operations-title">
            <span className="operations-title__icon">
              <Icon size={23} aria-hidden="true" />
            </span>
            <div>
              <span className="eyebrow">{presentation.eyebrow}</span>
              <h1>{presentation.title}</h1>
              <p>{presentation.description}</p>
            </div>
          </div>
        </header>
        <section className="module-workspace operations-data-state" role="status">
          <strong>Payroll control requires organization-wide access</strong>
          <p>
            Your role is limited to selected campuses. Payroll runs combine staff across the whole
            organization, so no payroll totals or approval actions are shown here. Ask an
            organization owner to grant the appropriate organization-wide payroll role.
          </p>
          <Button asChild variant="secondary">
            <Link to="/app/today">Return to today</Link>
          </Button>
        </section>
      </main>
    );
  }

  if (snapshotQuery.isPending) return <LoadingScreen />;
  if (snapshotQuery.isError || !snapshot) {
    if (isSelfService && isUnlinkedSelfServiceError(snapshotQuery.error)) {
      return (
        <main className="workspace-main operations-page">
          <header className="operations-header">
            <div className="operations-title">
              <span className="operations-title__icon">
                <Icon size={23} aria-hidden="true" />
              </span>
              <div>
                <span className="eyebrow">Staff self-service</span>
                <h1>Staff access is not linked</h1>
                <p>
                  This signed-in account can manage the organization, but it is not connected to a
                  staff record. Personal attendance, leave, and payslips stay unavailable until an
                  administrator links the account to the correct person.
                </p>
              </div>
            </div>
          </header>
          <section className="module-workspace operations-data-state" role="status">
            <strong>Your management workspace is still fully available</strong>
            <p>
              Return to Today for principal controls, or open your account profile to confirm the
              organization and access role assigned to this login.
            </p>
            <div className="self-service-form__actions">
              <Button asChild>
                <Link to="/app/today">Return to Today</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link to="/me/profile">View account profile</Link>
              </Button>
            </div>
          </section>
        </main>
      );
    }
    return (
      <main className="workspace-main">
        <ErrorState onRetry={() => void snapshotQuery.refetch()} />
      </main>
    );
  }

  return (
    <main className="workspace-main operations-page">
      <header className="operations-header">
        <div className="operations-title">
          <span className="operations-title__icon">
            <Icon size={23} aria-hidden="true" />
          </span>
          <div>
            <span className="eyebrow">{heading.eyebrow}</span>
            <h1>{heading.title}</h1>
            <p>{heading.description}</p>
          </div>
        </div>
        {heading.action &&
        headerActionAllowed &&
        !(module === "administration" && pathname === "/app/settings") &&
        !(module === "governance" && pathname === "/app/reports") ? (
          <Button
            disabled={payrollDraft.isPending || reportExport.isPending}
            onClick={primaryAction}
          >
            {module === "attendance" ? (
              <Plus size={17} />
            ) : module === "payroll" ? (
              <Play size={17} />
            ) : module === "people" ? (
              <Plus size={17} />
            ) : module === "governance" ? (
              <FileSpreadsheet size={17} />
            ) : (
              <ArrowRight size={17} />
            )}
            {payrollDraft.isPending || reportExport.isPending ? "Working…" : heading.action}
          </Button>
        ) : null}
      </header>

      <nav className="module-tabs" aria-label={`${heading.title} sections`}>
        {heading.tabs.map((tab) => {
          const tabUrl = new URL(tab.to, window.location.origin);
          const currentSearch = new URLSearchParams(search);
          const targetSearch = tabUrl.searchParams;
          const active =
            pathname === tabUrl.pathname && targetSearch.get("view") === currentSearch.get("view");
          return (
            <Link className={active ? "is-active" : ""} key={tab.to} to={tab.to}>
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {notice ? (
        <div
          className={`operations-notice operations-notice--${notice.tone}`}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          {notice.tone === "error" ? (
            <AlertTriangle size={17} aria-hidden="true" />
          ) : notice.tone === "info" ? (
            <Info size={17} aria-hidden="true" />
          ) : (
            <Check size={17} aria-hidden="true" />
          )}
          <span>{notice.message}</span>
          <button onClick={() => setNotice(null)} type="button">
            Dismiss
          </button>
        </div>
      ) : null}

      {setupQuery.data && ["attendance", "people", "payroll"].includes(module) ? (
        <WorkspaceLaunchpad
          canAddStaff={canManageStaff}
          canGeneratePayroll={canPreparePayroll}
          canRecordAttendance={canCaptureAttendance}
          module={module}
          onAddStaff={() => {
            if (module === "people") setAddStaffOpen(true);
            else void navigate("/app/people?compose=staff");
          }}
          onGeneratePayroll={() => payrollDraft.mutate()}
          onRecordAttendance={() => {
            if (module === "attendance") setCaptureOpen(true);
            else void navigate("/app/attendance");
          }}
          state={setupQuery.data}
        />
      ) : null}

      {pathname !== "/me/profile" && !selfRecordsPending && !selfRecordsError ? (
        <section className="operations-metrics" aria-label="Module summary">
          {displayedMetrics.map((metric) => (
            <article key={metric.label}>
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
              <small className={`tone-${metric.tone}`}>{metric.detail}</small>
            </article>
          ))}
          <article className="operations-metrics__freshness">
            <span>Source freshness</span>
            <strong>
              <RefreshCw size={17} /> Current
            </strong>
            <small>
              {new Date(snapshot.updatedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit"
              })}
            </small>
          </article>
        </section>
      ) : null}

      {simulatorOpen ? <PolicySimulator onClose={() => setSimulatorOpen(false)} /> : null}
      {requestOpen && isSelfService ? (
        <SelfRequestPanel
          busy={selfRequest.isPending}
          onCancel={() => setRequestOpen(false)}
          onSubmit={(values) => selfRequest.mutate(values)}
          records={selfHistoryRecords}
        />
      ) : null}

      {leaveRequestOpen && pathname === "/me/leave" ? (
        <LeaveRequestPanel
          attachmentRequiredCount={
            (leaveOptionsQuery.data?.leaveTypes ?? []).filter(
              (leaveType) => leaveType.requiresAttachment
            ).length
          }
          busy={leaveRequest.isPending}
          error={formError}
          leaveTypes={(leaveOptionsQuery.data?.leaveTypes ?? [])
            .filter((leaveType) => !leaveType.requiresAttachment)
            .map((leaveType) => ({
              id: leaveType.id,
              name: leaveType.name,
              allowsHalfDay: leaveType.allowsHalfDay,
              isPaid: leaveType.isPaid
            }))}
          onCancel={() => {
            setLeaveRequestOpen(false);
            setFormError(null);
          }}
          onSubmit={(values) => leaveRequest.mutate(values)}
        />
      ) : null}

      {pathname === "/me/profile" ? (
        <SelfProfilePanel
          branches={branches}
          email={context?.email ?? ""}
          fullName={context?.fullName ?? "Signed-in member"}
          metrics={snapshot.metrics}
          profile={selfProfileQuery.data ?? null}
          roleNames={context?.memberships[0]?.roleNames ?? []}
          tenantName={tenantName ?? "Current organization"}
        />
      ) : null}

      {selfRecordsPending ? (
        <section className="module-workspace operations-data-state" aria-busy="true" role="status">
          <strong>Loading your records…</strong>
          <p>Reading the personal records available to this signed-in account.</p>
        </section>
      ) : null}

      {selfRecordsError ? (
        <ErrorState
          onRetry={() => {
            if (["/me/today", "/me/history"].includes(pathname)) {
              void selfHistoryQuery.refetch();
            } else {
              void selfRequestsQuery.refetch();
            }
          }}
        />
      ) : null}

      {module === "administration" && pathname === "/app/settings" && settingsQuery.data ? (
        <OrganizationSettingsPanel
          busy={settingsUpdate.isPending}
          canEdit={!pilotMode && hasCapability("tenant.settings.manage")}
          error={formError}
          onSave={(values) => settingsUpdate.mutate(values)}
          settings={{
            displayName: tenantName ?? "Current organization",
            currencyCode: "PKR",
            timezone: settingsQuery.data.timezone,
            locale: settingsQuery.data.locale,
            attendanceDayCloseTime: settingsQuery.data.attendanceDayCloseTime.slice(0, 5),
            payrollDay: settingsQuery.data.payrollDay,
            enabledLocales: settingsQuery.data.enabledLocales,
            dateFormat: settingsQuery.data.dateFormat,
            supportEmail: settingsQuery.data.supportEmail ?? ""
          }}
        />
      ) : null}

      {module === "administration" && pathname === "/app/settings" && settingsQuery.isPending ? (
        <section className="module-workspace operations-data-state" aria-busy="true" role="status">
          <strong>Loading organization settings…</strong>
          <p>Reading the current saved values for this organization.</p>
        </section>
      ) : null}

      {module === "administration" && pathname === "/app/settings" && settingsQuery.isError ? (
        <ErrorState onRetry={() => void settingsQuery.refetch()} />
      ) : null}

      {module === "governance" && pathname === "/app/reports" ? (
        <ReportCatalogue
          allowedKeys={allowedReportKeys}
          branchName={branches.find((branch) => branch.id === branchId)?.name ?? null}
          busyKey={reportExport.isPending ? reportExport.variables : null}
          onExport={(reportKey) => reportExport.mutate(reportKey)}
        />
      ) : null}

      {module === "payroll" && payrollWorkspaceQuery.data ? (
        <PayrollControlPanel
          busyAction={
            payrollPayment.isPending
              ? "payment"
              : payrollTransition.isPending
                ? `transition:${payrollTransition.variables.targetState}`
                : payrollAdjustment.isPending
                  ? "adjustment"
                  : null
          }
          canApprove={canApprovePayroll}
          canLock={canLockPayroll}
          canMarkPaid={canMarkPayrollPaid}
          canPrepare={canPreparePayroll}
          data={mapPayrollWorkspace(payrollWorkspaceQuery.data)}
          onAdjustmentDecision={(adjustmentId, decision) =>
            payrollAdjustment.mutate({ adjustmentId, decision })
          }
          onRecordPayment={(runId, values) => payrollPayment.mutate({ runId, values })}
          onTransition={(runId, targetState) => payrollTransition.mutate({ runId, targetState })}
          view={view}
        />
      ) : null}

      {module === "payroll" && payrollWorkspaceQuery.isPending ? (
        <section className="module-workspace operations-data-state" aria-busy="true" role="status">
          <strong>Loading payroll controls…</strong>
          <p>Reading the current run, adjustment decisions, and payment evidence.</p>
        </section>
      ) : null}

      {module === "payroll" && payrollWorkspaceQuery.isError ? (
        <ErrorState onRetry={() => void payrollWorkspaceQuery.refetch()} />
      ) : null}

      {module !== "payroll" &&
      !(module === "governance" && pathname === "/app/reports") &&
      pathname !== "/me/profile" &&
      !selfRecordsPending &&
      !selfRecordsError &&
      !(module === "administration" && pathname === "/app/settings") ? (
        <ModuleViewPanel
          module={module}
          onNotice={(message) => showNotice(message)}
          onRunSimulator={() => setSimulatorOpen(true)}
          onSelect={(record) => setSelectedId(record.id)}
          pathname={pathname}
          records={visibleRecords}
          selected={selected}
          view={view}
        />
      ) : null}

      {!replacesRecords && !selfRecordsPending && !selfRecordsError ? (
        <div className="operations-grid">
          <OperationsTable
            emptyState={emptyState}
            onSelect={(record) => {
              setSelectedId(record.id);
              if (module === "people") void navigate(`/app/people/${record.id}`);
              if (module === "payroll") void navigate(`/app/payroll/${record.id}`);
              if (module === "exceptions") void navigate(`/app/exceptions/${record.id}`);
            }}
            records={visibleRecords}
            selectedId={selected?.id ?? null}
          />
          <RecordInspector
            canDecide={Boolean(selected && hasCapability(attentionCapability(selected)))}
            module={module}
            onDecision={(decision) => {
              if (selected) review.mutate({ id: selected.id, decision });
            }}
            record={selected}
            selfService={isSelfService}
          />
        </div>
      ) : null}

      {module === "attendance" && canCaptureAttendance ? (
        <CaptureDialog
          busy={capture.isPending}
          canAddStaff={canManageStaff}
          onAddStaff={() => {
            setCaptureOpen(false);
            void navigate("/app/people?compose=staff");
          }}
          onOpenChange={setCaptureOpen}
          onSubmit={async (values) => {
            await capture.mutateAsync(values);
          }}
          open={captureOpen}
          staff={snapshot.records}
        />
      ) : null}

      {!isSelfService && canManageStaff ? (
        <AddStaffDialog
          busy={addStaff.isPending}
          onOpenChange={(open) => {
            setAddStaffOpen(open);
            if (
              !open &&
              module === "people" &&
              new URLSearchParams(search).get("compose") === "staff"
            ) {
              void navigate("/app/people", { replace: true });
            }
          }}
          onSubmit={async (values) => {
            await addStaff.mutateAsync(values);
          }}
          open={addStaffOpen}
        />
      ) : null}
    </main>
  );
}

function RecordInspector({
  canDecide,
  module,
  record,
  onDecision,
  selfService
}: {
  canDecide: boolean;
  module: OperationsModuleKey;
  record: OperationsRecord | null;
  onDecision: (decision: "approved" | "rejected" | "needs_information") => void;
  selfService: boolean;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  if (!record) {
    return (
      <aside className="record-inspector operations-empty">
        <ShieldCheck size={22} />
        <strong>No record selected</strong>
        <p>The workspace is clear or the current filter has no results.</p>
      </aside>
    );
  }
  return (
    <aside className="record-inspector">
      <div className="record-inspector__heading">
        <span className="eyebrow">Evidence panel</span>
        <h2>{record.title}</h2>
        <p>{record.description}</p>
        <StatusBadge tone={record.tone}>{record.status.replaceAll("_", " ")}</StatusBadge>
      </div>
      <dl>
        {record.metadata.map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd>{formatEvidenceValue(item.label, item.value)}</dd>
          </div>
        ))}
      </dl>
      {module === "exceptions" && !selfService ? (
        <div className="decision-stack">
          <p>
            {canDecide
              ? "Decision note and original evidence are retained in the audit event."
              : "Your role can read this evidence but cannot record a decision."}
          </p>
          <Button disabled={!canDecide} onClick={() => onDecision("approved")}>
            <Check size={16} /> Approve with evidence
          </Button>
          <Button
            disabled={!canDecide}
            onClick={() => onDecision("needs_information")}
            variant="secondary"
          >
            Ask for clarification
          </Button>
          <Button disabled={!canDecide} onClick={() => onDecision("rejected")} variant="quiet">
            Reject request
          </Button>
        </div>
      ) : null}
      {module === "people" ? (
        <div className="inspector-callout">
          <Fingerprint size={18} />
          <div>
            <strong>Private contract vault</strong>
            <p>Salary and documents require contract capability; signed URLs expire.</p>
          </div>
        </div>
      ) : null}
      {module === "payroll" ? (
        <div className="inspector-callout">
          <Landmark size={18} />
          <div>
            <strong>Calculation evidence locked by state</strong>
            <p>
              Every component stores policy, contract, attendance snapshot, and integer-paisa
              amount.
            </p>
          </div>
        </div>
      ) : null}
      <button
        className="copy-record"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(record.id);
            setCopyState("copied");
          } catch {
            setCopyState("failed");
          }
        }}
        type="button"
      >
        {copyState === "copied"
          ? "Record ID copied"
          : copyState === "failed"
            ? "Copy failed; select the ID above"
            : "Copy record ID"}
      </button>
    </aside>
  );
}

function SelfRequestPanel({
  records,
  busy,
  onCancel,
  onSubmit
}: {
  records: OperationsRecord[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (values: {
    attendanceDayId: string;
    occurredAt: string;
    reason: string;
    kind: "add_check_in" | "add_check_out";
  }) => void;
}) {
  const [attendanceDayId, setAttendanceDayId] = useState(records[0]?.id ?? "");
  const [kind, setKind] = useState<"add_check_in" | "add_check_out">("add_check_out");
  const [occurredAt, setOccurredAt] = useState("");
  const [reason, setReason] = useState("");
  const valid = attendanceDayId.length > 0 && reason.trim().length >= 8 && occurredAt.length > 0;
  return (
    <section className="self-request-panel" aria-labelledby="self-request-title">
      <div>
        <span className="eyebrow">Auditable staff request</span>
        <h2 id="self-request-title">Request a missing-punch correction</h2>
        <p>
          The original attendance day remains unchanged until an authorized manager decides this
          request.
        </p>
      </div>
      <label>
        Attendance day
        <select
          onChange={(event) => setAttendanceDayId(event.target.value)}
          value={attendanceDayId}
        >
          {records.map((record) => (
            <option key={record.id} value={record.id}>
              {record.title} · {record.status.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      <label>
        Correction
        <select
          onChange={(event) =>
            setKind(event.target.value === "add_check_in" ? "add_check_in" : "add_check_out")
          }
          value={kind}
        >
          <option value="add_check_out">Add checkout</option>
          <option value="add_check_in">Add check-in</option>
        </select>
      </label>
      <label>
        Requested time
        <input
          onChange={(event) => setOccurredAt(event.target.value)}
          type="datetime-local"
          value={occurredAt}
        />
      </label>
      <label>
        Explanation
        <textarea
          onChange={(event) => setReason(event.target.value)}
          placeholder="Explain what happened"
          rows={2}
          value={reason}
        />
      </label>
      <div>
        <Button onClick={onCancel} variant="secondary">
          Cancel
        </Button>
        <Button
          disabled={!valid || busy}
          onClick={() => onSubmit({ attendanceDayId, occurredAt, reason, kind })}
        >
          {busy ? "Submitting…" : "Submit request"}
        </Button>
      </div>
    </section>
  );
}

function PolicySimulator({ onClose }: { onClose: () => void }) {
  const [grace, setGrace] = useState(10);
  const [arrival, setArrival] = useState(12);
  const result =
    arrival <= 0 ? "Present" : arrival <= grace ? "Late within grace" : "Late beyond grace";
  return (
    <section className="policy-simulator" aria-labelledby="simulator-title">
      <div>
        <span className="eyebrow">No-write simulator</span>
        <h2 id="simulator-title">Test an attendance rule</h2>
        <p>Changing these values does not activate a policy or modify attendance.</p>
      </div>
      <label>
        Grace minutes{" "}
        <input
          max="60"
          min="0"
          onChange={(event) => setGrace(event.target.valueAsNumber)}
          type="number"
          value={grace}
        />
      </label>
      <label>
        Arrival after shift{" "}
        <input
          max="180"
          min="-60"
          onChange={(event) => setArrival(event.target.valueAsNumber)}
          type="number"
          value={arrival}
        />
      </label>
      <div className="simulator-result">
        <small>Derived result</small>
        <strong>{result}</strong>
        <span>{Math.max(0, arrival)} late minutes · payroll proposal not automatic</span>
      </div>
      <Button onClick={onClose} variant="secondary">
        Close simulator
      </Button>
    </section>
  );
}
