import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarClock,
  Check,
  ClipboardCheck,
  FileBarChart2,
  FileSpreadsheet,
  Fingerprint,
  Landmark,
  ListChecks,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  UsersRound
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Button, StatusBadge } from "@nizamhq/ui";
import {
  fetchOperationsSnapshot,
  fetchSelfServiceSnapshot,
  fetchWorkspaceSetupState,
  generateLatestPayrollDraft,
  getPilotOperationsSnapshot,
  getPilotSelfServiceSnapshot,
  onboardStaffMember,
  queueAttendanceEvent,
  requestReportExport,
  reviewAttentionItem,
  submitAttendanceCapture,
  submitMissingPunchCorrection,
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
import { OperationsTable } from "../../features/operations/OperationsTable";
import { WorkspaceLaunchpad } from "../../features/operations/WorkspaceLaunchpad";

type ModulePresentation = {
  eyebrow: string;
  title: string;
  description: string;
  action: string;
  tabs: readonly { label: string; to: string }[];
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
    (module === "administration" && pathname !== "/app/settings") ||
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
      "Generate explainable PKR calculations, decide proposals, approve, lock, and record payment.",
    action: "Generate draft",
    tabs: [{ label: "Periods", to: "/app/payroll" }]
  },
  governance: {
    eyebrow: "Module 7 · Audit, Reports and Self-Service",
    title: "Reports and audit",
    description: "Private exports, accountable change history, payslips, and staff-owned requests.",
    action: "Queue report export",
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
    action: "Open setup checklist",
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

function downloadPilotReport() {
  const content =
    "report,generated_at,scope\nDaily attendance," +
    new Date().toISOString() +
    ",Pilot workspace\n";
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "principaldesk-pilot-attendance-report.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

function localDateTimeToIso(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("invalid_event_time");
  return date.toISOString();
}

export default function OperationsPage({ module }: { module: OperationsModuleKey }) {
  const { pathname, search } = useLocation();
  const isSelfService = pathname.startsWith("/me/");
  const navigate = useNavigate();
  const params = useParams();
  const queryClient = useQueryClient();
  const { pilotMode, supabase } = useAuth();
  const { tenantId, branchId } = useWorkspace();
  const presentation = presentations[module];
  const Icon = moduleIcons[module];
  const [selectedId, setSelectedId] = useState<string | null>(
    params.id ?? params.staffId ?? params.period ?? null
  );
  const [captureOpen, setCaptureOpen] = useState(false);
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const queryKey = ["operations", module, tenantId, branchId];
  const view = new URLSearchParams(search).get("view");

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
    if (module === "payroll" && (view === "adjustments" || view === "payments")) {
      void navigate("/app/payroll", { replace: true });
    }
  }, [module, navigate, view]);

  useEffect(() => {
    if (
      !isSelfService &&
      module === "people" &&
      new URLSearchParams(search).get("compose") === "staff"
    ) {
      setAddStaffOpen(true);
    }
  }, [isSelfService, module, search]);

  const snapshotQuery = useQuery({
    queryKey,
    enabled: Boolean(tenantId && branchId && (pilotMode || supabase)),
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
      if (isSelfService) return fetchSelfServiceSnapshot(supabase, tenantId);
      return fetchOperationsSnapshot(supabase, module, tenantId, branchId);
    }
  });

  const setupQuery = useQuery({
    queryKey: ["workspace-setup", tenantId, branchId],
    enabled: Boolean(!isSelfService && tenantId && branchId && (pilotMode || supabase)),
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
      setNotice(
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
      setNotice(
        duplicate
          ? "That staff code or work email is already in use. Choose a unique value and retry."
          : "The staff member was not created. Nothing was changed; verify your access and the entered details."
      );
    }
  });

  const action = useMutation({
    mutationFn: async (kind: "payroll" | "export") => {
      if (kind === "export" && pilotMode) {
        downloadPilotReport();
        return;
      }
      if (pilotMode) return;
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      if (kind === "payroll") await generateLatestPayrollDraft(supabase, tenantId);
      else
        await requestReportExport(
          supabase,
          tenantId,
          "daily_attendance",
          "csv",
          runtimeConfig.supabase
        );
    },
    onSuccess: (_data, kind) => {
      setNotice(
        kind === "payroll"
          ? "Payroll draft generated with a new source fingerprint."
          : "Report export queued. It will appear as a private expiring file."
      );
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: () =>
      setNotice(
        "The operation could not be completed. Review access and source readiness, then retry."
      )
  });

  const capture = useMutation({
    mutationFn: async (values: CaptureValues) => {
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
      setNotice(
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
      setNotice(
        "Attendance was not recorded. The source event remains unchanged; retry after checking access and time."
      )
  });

  const review = useMutation({
    mutationFn: async (input: {
      id: string;
      decision: "approved" | "rejected" | "needs_information";
    }) => {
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
      setNotice(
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
      setNotice("The review was not saved. Nothing was changed; verify the case state and retry.")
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
    onSuccess: () => {
      setRequestOpen(false);
      setNotice("Correction request submitted with the original day preserved for manager review.");
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: () =>
      setNotice(
        "The correction request was not submitted. Select an attendance day and review the requested time."
      )
  });

  const snapshot = snapshotQuery.data;
  const visibleRecords = useMemo(() => {
    if (!snapshot) return [];
    if (pathname === "/app/leave") {
      return snapshot.records.filter((record) =>
        `${record.title} ${record.description}`.toLowerCase().includes("leave")
      );
    }
    if (pathname === "/me/payslips") {
      return snapshot.records.filter((record) =>
        record.description.toLowerCase().includes("payroll")
      );
    }
    if (pathname === "/me/leave") {
      return snapshot.records.filter((record) =>
        `${record.title} ${record.description} ${record.metadata
          .map((item) => item.value)
          .join(" ")}`
          .toLowerCase()
          .includes("leave")
      );
    }
    if (["/me/today", "/me/history", "/me/requests"].includes(pathname)) {
      return snapshot.records.filter((record) =>
        record.description.toLowerCase().includes("attendance")
      );
    }
    return snapshot.records;
  }, [pathname, snapshot]);
  const selected = useMemo(
    () => visibleRecords.find((record) => record.id === selectedId) ?? visibleRecords[0] ?? null,
    [selectedId, visibleRecords]
  );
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
          actionLabel: "Add staff member",
          onAction: () => void navigate("/app/people?compose=staff")
        }
      : module === "people"
        ? {
            title: "Build your staff directory",
            description:
              "Create the first staff record with its contract, designation, salary foundation, and standard shift.",
            actionLabel: "Add first staff member",
            onAction: () => setAddStaffOpen(true)
          }
        : module === "payroll"
          ? {
              title: "No payroll draft has been generated",
              description:
                (setupQuery.data?.staffCount ?? 0) > 0
                  ? "The current pay period is ready. Generate the first explainable payroll draft."
                  : "Add at least one contracted staff member before generating payroll.",
              actionLabel:
                (setupQuery.data?.staffCount ?? 0) > 0
                  ? "Generate payroll draft"
                  : "Add staff member",
              onAction: () => {
                if ((setupQuery.data?.staffCount ?? 0) > 0) action.mutate("payroll");
                else void navigate("/app/people?compose=staff");
              }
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
                    title: "Administration setup is incomplete",
                    description:
                      "Open the guided checklist to finish the organization settings required for launch.",
                    actionLabel: "Open setup checklist",
                    onAction: () => setSetupOpen(true)
                  };

  const heading = isSelfService
    ? {
        ...presentation,
        eyebrow: "Module 7 · Staff Self-Service",
        title: "My records",
        description:
          "Your own attendance, requests, leave, profile, and payslips. Another staff member's records are never shown.",
        action: "Request correction",
        tabs: [
          { label: "Today", to: "/me/today" },
          { label: "History", to: "/me/history" },
          { label: "Requests", to: "/me/requests" },
          { label: "Leave", to: "/me/leave" },
          { label: "Payslips", to: "/me/payslips" },
          { label: "Profile", to: "/me/profile" }
        ]
      }
    : presentation;

  function primaryAction() {
    if (isSelfService) {
      if (pathname !== "/me/requests") {
        void navigate("/me/requests?compose=correction");
      } else {
        setRequestOpen(true);
      }
    } else if (module === "attendance") setCaptureOpen(true);
    else if (module === "exceptions") {
      const first = snapshot?.records[0];
      if (first) {
        setSelectedId(first.id);
        void navigate(`/app/exceptions/${first.id}`);
      } else setNotice("There are no open cases to review.");
    } else if (module === "calendar") setSimulatorOpen(true);
    else if (module === "people") setAddStaffOpen(true);
    else if (module === "payroll") {
      if ((setupQuery.data?.staffCount ?? 0) === 0) {
        void navigate("/app/people?compose=staff");
      } else action.mutate("payroll");
    } else if (module === "governance") action.mutate("export");
    else setSetupOpen((value) => !value);
  }

  if (snapshotQuery.isPending) return <LoadingScreen />;
  if (snapshotQuery.isError || !snapshot) {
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
        <Button disabled={action.isPending} onClick={primaryAction}>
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
          {action.isPending ? "Working…" : heading.action}
        </Button>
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
        <div className="operations-notice" role="status">
          <Check size={17} aria-hidden="true" />
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} type="button">
            Dismiss
          </button>
        </div>
      ) : null}

      {setupQuery.data && ["attendance", "people", "payroll"].includes(module) ? (
        <WorkspaceLaunchpad
          module={module}
          onAddStaff={() => {
            if (module === "people") setAddStaffOpen(true);
            else void navigate("/app/people?compose=staff");
          }}
          onGeneratePayroll={() => action.mutate("payroll")}
          onRecordAttendance={() => {
            if (module === "attendance") setCaptureOpen(true);
            else void navigate("/app/attendance");
          }}
          state={setupQuery.data}
        />
      ) : null}

      <section className="operations-metrics" aria-label="Module summary">
        {snapshot.metrics.map((metric) => (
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

      {simulatorOpen ? <PolicySimulator onClose={() => setSimulatorOpen(false)} /> : null}
      {setupOpen ? <SetupChecklist /> : null}
      {requestOpen && isSelfService ? (
        <SelfRequestPanel
          busy={selfRequest.isPending}
          onCancel={() => setRequestOpen(false)}
          onSubmit={(values) => selfRequest.mutate(values)}
          records={snapshot.records.filter((record) => record.description === "My attendance day")}
        />
      ) : null}

      <ModuleViewPanel
        module={module}
        onExport={() => action.mutate("export")}
        onNotice={setNotice}
        onRunSimulator={() => setSimulatorOpen(true)}
        onSelect={(record) => setSelectedId(record.id)}
        pathname={pathname}
        records={visibleRecords}
        selected={selected}
        view={module === "payroll" ? null : view}
      />

      {!replacesRecords ? (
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
            module={module}
            onDecision={(decision) => {
              if (selected) review.mutate({ id: selected.id, decision });
            }}
            onExport={() => action.mutate("export")}
            record={selected}
            selfService={isSelfService}
          />
        </div>
      ) : null}

      {module === "attendance" ? (
        <CaptureDialog
          busy={capture.isPending}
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

      {!isSelfService ? (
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
  module,
  record,
  onDecision,
  onExport,
  selfService
}: {
  module: OperationsModuleKey;
  record: OperationsRecord | null;
  onDecision: (decision: "approved" | "rejected" | "needs_information") => void;
  onExport: () => void;
  selfService: boolean;
}) {
  const [copied, setCopied] = useState(false);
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
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
      {module === "exceptions" && !selfService ? (
        <div className="decision-stack">
          <p>Decision note and original evidence are retained in the audit event.</p>
          <Button onClick={() => onDecision("approved")}>
            <Check size={16} /> Approve with evidence
          </Button>
          <Button onClick={() => onDecision("needs_information")} variant="secondary">
            Ask for clarification
          </Button>
          <Button onClick={() => onDecision("rejected")} variant="quiet">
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
      {module === "governance" ? (
        <Button onClick={onExport} variant="secondary">
          <Upload size={16} /> Export selected report
        </Button>
      ) : null}
      <button
        className="copy-record"
        onClick={() => {
          void navigator.clipboard.writeText(record.id);
          setCopied(true);
        }}
        type="button"
      >
        {copied ? "Record ID copied" : "Copy record ID"}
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

function SetupChecklist() {
  const [done, setDone] = useState<string[]>([]);
  const steps = [
    "Identity and locales",
    "Branch and timezone",
    "Schedules",
    "Attendance and payroll policy",
    "Staff import",
    "Review and launch"
  ];
  return (
    <section className="setup-checklist" aria-labelledby="setup-title">
      <div>
        <span className="eyebrow">Guided onboarding</span>
        <h2 id="setup-title">Tenant setup checklist</h2>
      </div>
      <div>
        {steps.map((step, index) => (
          <button
            className={done.includes(step) ? "is-done" : ""}
            key={step}
            onClick={() =>
              setDone((current) =>
                current.includes(step)
                  ? current.filter((item) => item !== step)
                  : [...current, step]
              )
            }
            type="button"
          >
            <span>{done.includes(step) ? <Check size={15} /> : index + 1}</span>
            <strong>{step}</strong>
          </button>
        ))}
      </div>
      <p>
        {done.length} of {steps.length} reviewed in this guided session.
      </p>
    </section>
  );
}
