import * as Dialog from "@radix-ui/react-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  UserRoundMinus,
  UsersRound,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { z } from "zod";
import { Button, StatusBadge } from "@nizamhq/ui";
import {
  fetchPeopleDirectory,
  onboardStaffMember,
  setStaffEmploymentState,
  staffTypes,
  updateStaffMember,
  type PeopleDirectorySnapshot,
  type StaffDirectoryPerson,
  type StaffType
} from "@nizamhq/data";
import { useAuth } from "../../app/providers/AuthProvider";
import { useWorkspace } from "../../app/providers/WorkspaceProvider";
import { ErrorState } from "../../components/ErrorState";
import { LoadingScreen } from "../../components/LoadingScreen";
import { AddStaffDialog, type AddStaffValues } from "../../features/operations/AddStaffDialog";
import {
  getPilotPeopleDirectory,
  persistPilotPeopleDirectory
} from "../../features/people/pilotPeople";

const staffTypeLabels: Record<StaffType, string> = {
  teacher: "Teacher",
  management: "Management",
  administration: "Administration",
  finance: "Finance",
  support: "Support",
  other: "Other"
};

function todayValue() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function formatDate(value: string | null) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(`${value}T00:00:00`));
}

function formatPkr(paisa: number) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0
  }).format(paisa / 100);
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function statusTone(status: StaffDirectoryPerson["employmentStatus"]) {
  if (status === "active") return "positive" as const;
  if (status === "on_leave" || status === "invited") return "info" as const;
  return "neutral" as const;
}

export default function PeoplePage() {
  const { staffId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { context, pilotMode, supabase } = useAuth();
  const { tenantId, branchId, branches, hasCapability } = useWorkspace();
  const canManageStaff = hasCapability("staff.manage");
  const canViewCompensation = hasCapability("contracts.read") || hasCapability("contracts.manage");
  const canManage = canManageStaff && hasCapability("contracts.manage");
  const queryKey = [
    "people-directory",
    context?.userId,
    tenantId,
    canViewCompensation ? "with-compensation" : "directory-only"
  ];
  const [search, setSearch] = useState("");
  const [campusFilter, setCampusFilter] = useState(
    branches.length > 1 ? "all" : (branchId ?? "all")
  );
  const [statusFilter, setStatusFilter] = useState<
    "current" | "active" | "on_leave" | "exited" | "all"
  >("current");
  const [typeFilter, setTypeFilter] = useState<StaffType | "all">("all");
  const [addOpen, setAddOpen] = useState(false);
  const [editPerson, setEditPerson] = useState<StaffDirectoryPerson | null>(null);
  const [lifecyclePerson, setLifecyclePerson] = useState<StaffDirectoryPerson | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);

  const directoryQuery = useQuery({
    queryKey,
    enabled: Boolean(tenantId && (pilotMode || supabase)),
    queryFn: () => {
      if (pilotMode) return Promise.resolve(getPilotPeopleDirectory());
      if (!supabase || !tenantId) throw new Error("workspace_not_ready");
      return fetchPeopleDirectory(supabase, tenantId, {
        includeCompensation: canViewCompensation
      });
    }
  });
  const directory = directoryQuery.data;
  const schedulableBranches = useMemo(() => {
    if (!directory) return [];
    return branches.filter((branch) =>
      directory.shifts.some((shift) => shift.branchId === null || shift.branchId === branch.id)
    );
  }, [branches, directory]);
  const canAddPerson = canManage && schedulableBranches.length > 0;
  const defaultAddBranchId = schedulableBranches.some((branch) => branch.id === branchId)
    ? (branchId ?? "")
    : (schedulableBranches[0]?.id ?? "");

  useEffect(() => {
    if (!canAddPerson) {
      setAddOpen(false);
      return;
    }
    if (searchParams.get("compose") === "staff") setAddOpen(true);
  }, [canAddPerson, searchParams]);

  const addPerson = useMutation({
    mutationFn: async (values: AddStaffValues) => {
      setAddError(null);
      if (!tenantId) throw new Error("workspace_not_ready");
      if (pilotMode) {
        return {
          id: crypto.randomUUID(),
          fullName: values.fullName,
          staffCode:
            values.staffCode ||
            `${branches.find((item) => item.id === values.branchId)?.code ?? "PD"}-025`
        };
      }
      if (!supabase) throw new Error("service_not_configured");
      return onboardStaffMember(supabase, {
        tenantId,
        branchId: values.branchId,
        fullName: values.fullName,
        ...(values.staffCode ? { staffCode: values.staffCode } : {}),
        staffType: values.staffType,
        roleLabel: values.roleLabel,
        joinedOn: values.joinedOn,
        baseSalaryPkr: Number(values.baseSalaryPkr),
        workEmail: values.workEmail,
        phone: values.phone,
        shiftTemplateId: values.shiftTemplateId
      });
    },
    onSuccess: (created, values) => {
      setAddOpen(false);
      setAddError(null);
      setNotice(`${created.fullName} was added and assigned to the campus schedule.`);
      if (pilotMode) {
        const branch = branches.find((item) => item.id === values.branchId);
        const shift = directory?.shifts.find((item) => item.id === values.shiftTemplateId);
        queryClient.setQueryData<PeopleDirectorySnapshot>(queryKey, (current) =>
          persistPilotPeopleDirectory({
            ...(current ?? getPilotPeopleDirectory()),
            updatedAt: new Date().toISOString(),
            people: [
              ...(current ?? getPilotPeopleDirectory()).people,
              {
                id: created.id,
                version: 1,
                branchId: values.branchId,
                branchName: branch?.name ?? "Campus",
                branchCode: branch?.code ?? "PD",
                designationId: null,
                designation: values.roleLabel,
                shiftTemplateId: values.shiftTemplateId,
                shiftName: shift?.name ?? "Campus schedule",
                staffCode: created.staffCode,
                fullName: values.fullName,
                staffType: values.staffType,
                workEmail: values.workEmail || null,
                phone: values.phone || null,
                employmentStatus: "active",
                joinedOn: values.joinedOn,
                exitedOn: null,
                baseSalaryPaisa: Math.round(Number(values.baseSalaryPkr) * 100),
                employmentType: "permanent",
                contractStartsOn: values.joinedOn,
                updatedAt: new Date().toISOString()
              }
            ]
          })
        );
      } else {
        void queryClient.invalidateQueries({ queryKey });
      }
      void queryClient.invalidateQueries({ queryKey: ["operations"] });
      void queryClient.invalidateQueries({ queryKey: ["workspace-setup"] });
      void queryClient.invalidateQueries({ queryKey: ["today-workspace"] });
      if (searchParams.get("compose") === "staff") {
        void navigate("/app/people", { replace: true });
      }
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "";
      setAddError(
        message.includes("23505")
          ? "That staff code or work email is already in use. Leave the code blank for an automatic one."
          : message.includes("campus_schedule_required")
            ? "This campus needs a working schedule before a person can be added. Set up the campus schedule, then try again."
            : "The person was not created. No changes were saved; review the fields and try again."
      );
    }
  });

  const updatePerson = useMutation({
    mutationFn: async (values: EditStaffValues) => {
      setEditError(null);
      if (!editPerson || !tenantId) throw new Error("staff_not_selected");
      if (pilotMode) return values;
      if (!supabase) throw new Error("service_not_configured");
      const nextSalaryPaisa = Math.round(Number(values.baseSalaryPkr) * 100);
      const salaryChanged =
        editPerson.baseSalaryPaisa === null || editPerson.baseSalaryPaisa !== nextSalaryPaisa;
      await updateStaffMember(supabase, {
        tenantId,
        staffId: editPerson.id,
        expectedVersion: editPerson.version,
        branchId: values.branchId,
        fullName: values.fullName,
        staffCode: values.staffCode,
        roleLabel: values.roleLabel,
        staffType: values.staffType,
        joinedOn: values.joinedOn,
        workEmail: values.workEmail,
        phone: values.phone,
        baseSalaryPkr: salaryChanged ? Number(values.baseSalaryPkr) : null,
        salaryEffectiveOn: values.salaryEffectiveOn,
        shiftTemplateId: values.shiftTemplateId
      });
      return values;
    },
    onSuccess: (values) => {
      if (!editPerson) return;
      const branch = branches.find((item) => item.id === values.branchId);
      const shift = directory?.shifts.find((item) => item.id === values.shiftTemplateId);
      if (pilotMode) {
        queryClient.setQueryData<PeopleDirectorySnapshot>(queryKey, (current) =>
          current
            ? persistPilotPeopleDirectory({
                ...current,
                updatedAt: new Date().toISOString(),
                people: current.people.map((person) =>
                  person.id === editPerson.id
                    ? {
                        ...person,
                        version: person.version + 1,
                        branchId: values.branchId,
                        branchName: branch?.name ?? person.branchName,
                        branchCode: branch?.code ?? person.branchCode,
                        fullName: values.fullName,
                        staffCode: values.staffCode,
                        designation: values.roleLabel,
                        shiftTemplateId: values.shiftTemplateId,
                        shiftName: shift?.name ?? person.shiftName,
                        staffType: values.staffType,
                        joinedOn: values.joinedOn,
                        workEmail: values.workEmail || null,
                        phone: values.phone || null,
                        baseSalaryPaisa: Math.round(Number(values.baseSalaryPkr) * 100),
                        contractStartsOn: values.salaryEffectiveOn,
                        updatedAt: new Date().toISOString()
                      }
                    : person
                )
              })
            : current
        );
      } else {
        void queryClient.invalidateQueries({ queryKey });
      }
      setNotice(`${values.fullName}'s details were updated.`);
      setEditError(null);
      setEditPerson(null);
      void queryClient.invalidateQueries({ queryKey: ["operations"] });
      void queryClient.invalidateQueries({ queryKey: ["workspace-setup"] });
      void queryClient.invalidateQueries({ queryKey: ["today-workspace"] });
    },
    onError: (error) => {
      setEditError(
        error instanceof Error && error.message.includes("40001")
          ? "This record changed in another session. Refresh it before editing again."
          : "The changes were not saved. Nothing was overwritten."
      );
    }
  });

  const lifecycle = useMutation({
    mutationFn: async (values: LifecycleValues) => {
      setLifecycleError(null);
      if (!lifecyclePerson || !tenantId) throw new Error("staff_not_selected");
      const action = lifecyclePerson.employmentStatus === "exited" ? "restore" : "end";
      if (pilotMode) return { ...values, action };
      if (!supabase) throw new Error("service_not_configured");
      await setStaffEmploymentState(supabase, {
        tenantId,
        staffId: lifecyclePerson.id,
        expectedVersion: lifecyclePerson.version,
        action,
        effectiveOn: values.effectiveOn,
        reason: values.reason
      });
      return { ...values, action };
    },
    onSuccess: (values) => {
      if (!lifecyclePerson) return;
      if (pilotMode) {
        queryClient.setQueryData<PeopleDirectorySnapshot>(queryKey, (current) =>
          current
            ? persistPilotPeopleDirectory({
                ...current,
                updatedAt: new Date().toISOString(),
                people: current.people.map((person) =>
                  person.id === lifecyclePerson.id
                    ? {
                        ...person,
                        version: person.version + 1,
                        employmentStatus: values.action === "end" ? "exited" : "active",
                        exitedOn: values.action === "end" ? values.effectiveOn : null,
                        updatedAt: new Date().toISOString()
                      }
                    : person
                )
              })
            : current
        );
      } else {
        void queryClient.invalidateQueries({ queryKey });
      }
      setNotice(
        values.action === "end"
          ? `${lifecyclePerson.fullName}'s employment ended. Historical records were preserved.`
          : `${lifecyclePerson.fullName} was restored to the active team.`
      );
      setLifecycleError(null);
      setLifecyclePerson(null);
      void queryClient.invalidateQueries({ queryKey: ["operations"] });
      void queryClient.invalidateQueries({ queryKey: ["workspace-setup"] });
      void queryClient.invalidateQueries({ queryKey: ["today-workspace"] });
      void navigate("/app/people", { replace: true });
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "";
      setLifecycleError(
        message.includes("cannot_end_own_employment")
          ? "You cannot end your own employment while signed in. Ask another owner to manage your record."
          : message.includes("last_tenant_owner_must_remain_active")
            ? "Add and activate another Tenant Owner before ending this owner's employment."
            : message.includes("locked_payroll_requires_adjustment")
              ? "This date belongs to locked payroll. Use a payroll adjustment instead of rewriting paid evidence."
              : "The employment status was not changed. No records were altered."
      );
    }
  });

  const filteredPeople = useMemo(() => {
    if (!directory) return [];
    const needle = search.trim().toLowerCase();
    return directory.people.filter((person) => {
      const matchesSearch =
        !needle ||
        [person.fullName, person.staffCode, person.designation, person.workEmail, person.phone]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle));
      const matchesCampus = campusFilter === "all" || person.branchId === campusFilter;
      const matchesType = typeFilter === "all" || person.staffType === typeFilter;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "current"
          ? person.employmentStatus !== "exited" && person.employmentStatus !== "archived"
          : person.employmentStatus === statusFilter);
      return matchesSearch && matchesCampus && matchesType && matchesStatus;
    });
  }, [campusFilter, directory, search, statusFilter, typeFilter]);
  const selected = directory?.people.find((person) => person.id === staffId) ?? null;

  if (directoryQuery.isPending) return <LoadingScreen />;
  if (directoryQuery.isError || !directory) {
    return (
      <main className="workspace-main people-page">
        <ErrorState onRetry={() => void directoryQuery.refetch()} />
      </main>
    );
  }

  const currentCount = directory.people.filter(
    (person) => !["exited", "archived"].includes(person.employmentStatus)
  ).length;
  const teacherCount = directory.people.filter(
    (person) => person.staffType === "teacher" && person.employmentStatus !== "exited"
  ).length;
  const needsDetails = directory.people.filter(
    (person) => person.employmentStatus !== "exited" && (!person.workEmail || !person.phone)
  ).length;

  return (
    <main className="workspace-main people-page">
      <header className="people-header">
        <div>
          <span className="eyebrow">Principal team workspace</span>
          <h1>Your team</h1>
          <p>Add, find, move, update, and safely offboard every teacher and employee.</p>
        </div>
        {canAddPerson ? (
          <Button onClick={() => setAddOpen(true)}>
            <Plus size={17} /> Add person
          </Button>
        ) : canManage ? (
          <Button
            disabled
            title={
              branches.length === 0
                ? "Set up an active campus before adding people"
                : "Set up a working schedule for an active campus before adding people"
            }
          >
            <Plus size={17} /> Add person
          </Button>
        ) : null}
      </header>

      {notice ? (
        <div className="operations-notice people-notice" role="status">
          <Check size={17} />
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} type="button">
            Dismiss
          </button>
        </div>
      ) : null}

      <section className="people-summary" aria-label="Team summary">
        <article>
          <span className="people-summary__icon">
            <UsersRound size={18} />
          </span>
          <div>
            <strong>{currentCount}</strong>
            <span>Current team</span>
          </div>
        </article>
        <article>
          <span className="people-summary__icon">
            <BadgeCheck size={18} />
          </span>
          <div>
            <strong>{teacherCount}</strong>
            <span>Teachers</span>
          </div>
        </article>
        <article className={needsDetails > 0 ? "needs-attention" : ""}>
          <span className="people-summary__icon">
            <ShieldCheck size={18} />
          </span>
          <div>
            <strong>{needsDetails}</strong>
            <span>Missing contact detail</span>
          </div>
        </article>
      </section>

      <section className="people-directory" aria-labelledby="people-directory-title">
        <div className="people-directory__heading">
          <div>
            <h2 id="people-directory-title">Staff directory</h2>
            <span>
              {filteredPeople.length} {filteredPeople.length === 1 ? "person" : "people"} shown
            </span>
          </div>
          <label className="people-search">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search people</span>
            <input
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, code, role, phone…"
              type="search"
              value={search}
            />
          </label>
        </div>

        <div className="people-filters" aria-label="Directory filters">
          <label>
            <span>Campus</span>
            <select
              aria-label="Filter by campus"
              onChange={(event) => setCampusFilter(event.target.value)}
              value={campusFilter}
            >
              <option value="all">All campuses</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Team</span>
            <select
              aria-label="Filter by team type"
              onChange={(event) => setTypeFilter(event.target.value as StaffType | "all")}
              value={typeFilter}
            >
              <option value="all">All roles</option>
              {staffTypes.map((type) => (
                <option key={type} value={type}>
                  {staffTypeLabels[type]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Status</span>
            <select
              aria-label="Filter by employment status"
              onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
              value={statusFilter}
            >
              <option value="current">Current team</option>
              <option value="active">Active</option>
              <option value="on_leave">On leave</option>
              <option value="exited">Former staff</option>
              <option value="all">All records</option>
            </select>
          </label>
        </div>

        {filteredPeople.length === 0 ? (
          <div className="people-empty">
            <UsersRound size={26} />
            <h3>
              {directory.people.length === 0
                ? "Add your first team member"
                : "No people match these filters"}
            </h3>
            <p>
              {directory.people.length === 0
                ? "One guided form creates the staff, contract, salary, and campus schedule."
                : "Change a filter or search term to find the person you need."}
            </p>
            {directory.people.length === 0 && canAddPerson ? (
              <Button onClick={() => setAddOpen(true)}>
                <Plus size={16} /> Add first person
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="people-roster">
            <div className="people-roster__head" aria-hidden="true">
              <span>Person</span>
              <span>Job</span>
              <span>Campus</span>
              <span>Status</span>
              <span />
            </div>
            {filteredPeople.map((person) => (
              <button
                className="person-row"
                key={person.id}
                onClick={() => void navigate(`/app/people/${person.id}`)}
                type="button"
              >
                <span className="person-identity">
                  <span className="person-avatar">{initials(person.fullName)}</span>
                  <span>
                    <strong>{person.fullName}</strong>
                    <small>{person.staffCode}</small>
                  </span>
                </span>
                <span className="person-job">
                  <strong>{person.designation}</strong>
                  <small>{staffTypeLabels[person.staffType]}</small>
                </span>
                <span className="person-campus">
                  <Building2 size={15} />
                  <span>{person.branchName}</span>
                </span>
                <StatusBadge tone={statusTone(person.employmentStatus)}>
                  {person.employmentStatus.replaceAll("_", " ")}
                </StatusBadge>
                <span className="person-row__open">
                  <ChevronRight size={16} />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="people-mobile-add">
        {canAddPerson ? (
          <Button onClick={() => setAddOpen(true)}>
            <Plus size={17} /> Add person
          </Button>
        ) : null}
      </div>

      <AddStaffDialog
        branches={schedulableBranches}
        busy={addPerson.isPending}
        defaultBranchId={defaultAddBranchId}
        errorMessage={addError}
        shifts={directory.shifts}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open && searchParams.get("compose") === "staff")
            void navigate("/app/people", { replace: true });
        }}
        onSubmit={async (values) => {
          await addPerson.mutateAsync(values);
        }}
        open={addOpen && canAddPerson}
      />

      <PersonDetails
        canManage={canManage}
        canViewCompensation={canViewCompensation}
        onClose={() => void navigate("/app/people", { replace: true })}
        onEdit={() => {
          if (!selected) return;
          setEditPerson(selected);
          void navigate("/app/people", { replace: true });
        }}
        onLifecycle={() => {
          if (!selected) return;
          setLifecyclePerson(selected);
          void navigate("/app/people", { replace: true });
        }}
        person={selected}
      />
      <EditStaffDialog
        branches={schedulableBranches}
        busy={updatePerson.isPending}
        errorMessage={editError}
        onOpenChange={(open) => !open && setEditPerson(null)}
        onSubmit={async (values) => {
          await updatePerson.mutateAsync(values);
        }}
        person={editPerson}
        shifts={directory.shifts}
      />
      <LifecycleDialog
        busy={lifecycle.isPending}
        errorMessage={lifecycleError}
        onOpenChange={(open) => !open && setLifecyclePerson(null)}
        onSubmit={async (values) => {
          await lifecycle.mutateAsync(values);
        }}
        person={lifecyclePerson}
      />
    </main>
  );
}

function PersonDetails({
  person,
  canManage,
  canViewCompensation,
  onClose,
  onEdit,
  onLifecycle
}: {
  person: StaffDirectoryPerson | null;
  canManage: boolean;
  canViewCompensation: boolean;
  onClose: () => void;
  onEdit: () => void;
  onLifecycle: () => void;
}) {
  return (
    <Dialog.Root onOpenChange={(open) => !open && onClose()} open={Boolean(person)}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay person-drawer-overlay" />
        <Dialog.Content className="person-drawer">
          {person ? (
            <>
              <div className="person-drawer__top">
                <span className="person-avatar person-avatar--large">
                  {initials(person.fullName)}
                </span>
                <div>
                  <Dialog.Title>{person.fullName}</Dialog.Title>
                  <Dialog.Description>
                    {person.designation} · {person.staffCode}
                  </Dialog.Description>
                </div>
                <Dialog.Close className="icon-button" aria-label="Close person details">
                  <X size={19} />
                </Dialog.Close>
              </div>

              <div className="person-drawer__status">
                <StatusBadge tone={statusTone(person.employmentStatus)}>
                  {person.employmentStatus.replaceAll("_", " ")}
                </StatusBadge>
                <span>{staffTypeLabels[person.staffType]}</span>
              </div>

              <section className="person-facts" aria-label="Employment details">
                <div>
                  <Building2 size={17} />
                  <span>
                    <small>Campus</small>
                    <strong>{person.branchName}</strong>
                  </span>
                </div>
                <div>
                  <BriefcaseBusiness size={17} />
                  <span>
                    <small>Job title</small>
                    <strong>{person.designation}</strong>
                  </span>
                </div>
                <div>
                  <CalendarDays size={17} />
                  <span>
                    <small>Joined</small>
                    <strong>{formatDate(person.joinedOn)}</strong>
                  </span>
                </div>
                <div>
                  <Clock3 size={17} />
                  <span>
                    <small>Schedule</small>
                    <strong>{person.shiftName}</strong>
                  </span>
                </div>
                <div>
                  <CircleDollarSign size={17} />
                  <span>
                    <small>Monthly base</small>
                    <strong>
                      {!canViewCompensation
                        ? "Restricted"
                        : person.baseSalaryPaisa === null
                          ? "Not configured"
                          : formatPkr(person.baseSalaryPaisa)}
                    </strong>
                  </span>
                </div>
              </section>

              <section className="person-contact" aria-labelledby="person-contact-title">
                <h3 id="person-contact-title">Contact</h3>
                <div>
                  <Mail size={16} />
                  <span>{person.workEmail ?? "No work email added"}</span>
                </div>
                <div>
                  <Phone size={16} />
                  <span>{person.phone ?? "No phone added"}</span>
                </div>
              </section>

              {person.employmentStatus === "exited" ? (
                <div className="person-history-note">
                  <ShieldCheck size={18} />
                  <span>
                    <strong>History preserved</strong>
                    <small>
                      Employment ended {formatDate(person.exitedOn)}. Attendance and payroll records
                      remain intact.
                    </small>
                  </span>
                </div>
              ) : null}

              {canManage ? (
                <div className="person-drawer__actions">
                  {person.employmentStatus !== "exited" ? (
                    <Button onClick={onEdit}>
                      <Pencil size={16} /> Edit person
                    </Button>
                  ) : null}
                  <Button onClick={onLifecycle} variant="secondary">
                    {person.employmentStatus === "exited" ? (
                      <RotateCcw size={16} />
                    ) : (
                      <UserRoundMinus size={16} />
                    )}
                    {person.employmentStatus === "exited" ? "Restore employment" : "End employment"}
                  </Button>
                </div>
              ) : null}
            </>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const editStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  staffCode: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9-]+$/),
  staffType: z.enum(["teacher", "management", "administration", "finance", "support", "other"]),
  roleLabel: z.string().trim().min(2).max(80),
  branchId: z.string().min(1),
  joinedOn: z.string().min(1),
  workEmail: z.union([z.literal(""), z.email()]),
  phone: z.string().trim().max(32),
  baseSalaryPkr: z.string().refine((value) => Number.isFinite(Number(value)) && Number(value) >= 0),
  salaryEffectiveOn: z.string().min(1),
  shiftTemplateId: z.string().min(1)
});
type EditStaffValues = z.infer<typeof editStaffSchema>;

function EditStaffDialog({
  person,
  branches,
  shifts,
  busy,
  errorMessage,
  onOpenChange,
  onSubmit
}: {
  person: StaffDirectoryPerson | null;
  branches: ReturnType<typeof useWorkspace>["branches"];
  shifts: PeopleDirectorySnapshot["shifts"];
  busy: boolean;
  errorMessage: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: EditStaffValues) => Promise<void>;
}) {
  const errorRef = useRef<HTMLParagraphElement>(null);
  const previousBranchId = useRef<string | undefined>(undefined);
  const {
    register,
    control,
    reset,
    setValue,
    handleSubmit,
    formState: { errors }
  } = useForm<EditStaffValues>({
    resolver: zodResolver(editStaffSchema)
  });
  useEffect(() => {
    if (!person) return;
    previousBranchId.current = person.branchId;
    reset({
      fullName: person.fullName,
      staffCode: person.staffCode,
      staffType: person.staffType,
      roleLabel: person.designation,
      branchId: person.branchId,
      shiftTemplateId: person.shiftTemplateId ?? "",
      joinedOn: person.joinedOn,
      workEmail: person.workEmail ?? "",
      phone: person.phone ?? "",
      baseSalaryPkr: String((person.baseSalaryPaisa ?? 0) / 100),
      salaryEffectiveOn: todayValue()
    });
  }, [person, reset]);
  const selectedBranchId = useWatch({ control, name: "branchId" });
  const selectedShiftId = useWatch({ control, name: "shiftTemplateId" });
  const availableShifts = useMemo(
    () =>
      shifts
        .filter((shift) => shift.branchId === null || shift.branchId === selectedBranchId)
        .sort((left, right) => {
          const branchPriority =
            Number(right.branchId === selectedBranchId) -
            Number(left.branchId === selectedBranchId);
          return branchPriority || left.name.localeCompare(right.name);
        }),
    [selectedBranchId, shifts]
  );
  useEffect(() => {
    if (!person || !selectedBranchId) return;
    const branchChanged = previousBranchId.current !== selectedBranchId;
    previousBranchId.current = selectedBranchId;
    if (branchChanged) {
      const originalShiftAvailable = availableShifts.some(
        (shift) => shift.id === person.shiftTemplateId
      );
      const nextShiftId =
        selectedBranchId === person.branchId && originalShiftAvailable
          ? (person.shiftTemplateId ?? "")
          : "";
      if (nextShiftId !== selectedShiftId) {
        setValue("shiftTemplateId", nextShiftId, { shouldValidate: true });
      }
      return;
    }
    if (availableShifts.some((shift) => shift.id === selectedShiftId)) return;
    if (!selectedShiftId) return;
    setValue("shiftTemplateId", "", { shouldValidate: true });
  }, [availableShifts, person, selectedBranchId, selectedShiftId, setValue]);
  useEffect(() => {
    if (errorMessage) errorRef.current?.focus();
  }, [errorMessage]);

  return (
    <Dialog.Root onOpenChange={onOpenChange} open={Boolean(person)}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content dialog-content--staff">
          <div className="dialog-heading">
            <span className="icon-frame">
              <Pencil size={18} />
            </span>
            <div>
              <Dialog.Title>Edit person</Dialog.Title>
              <Dialog.Description>
                Update the details a principal uses every day.
              </Dialog.Description>
            </div>
            <Dialog.Close className="icon-button" aria-label="Close">
              <X size={18} />
            </Dialog.Close>
          </div>
          <form className="operations-form edit-staff-form" onSubmit={handleSubmit(onSubmit)}>
            <div className="form-grid">
              <label>
                Full name
                <input aria-invalid={Boolean(errors.fullName)} {...register("fullName")} />
                {errors.fullName ? (
                  <small className="field-error">Enter a valid full name.</small>
                ) : null}
              </label>
              <label>
                Staff code
                <input aria-invalid={Boolean(errors.staffCode)} {...register("staffCode")} />
                {errors.staffCode ? (
                  <small className="field-error">Use letters, numbers, and hyphens.</small>
                ) : null}
              </label>
            </div>
            <div className="form-grid">
              <label>
                Team
                <select {...register("staffType")}>
                  {staffTypes.map((type) => (
                    <option key={type} value={type}>
                      {staffTypeLabels[type]}
                    </option>
                  ))}
                </select>
                {errors.staffType ? (
                  <small className="field-error">Choose a valid team type.</small>
                ) : null}
              </label>
              <label>
                Job title
                <input aria-invalid={Boolean(errors.roleLabel)} {...register("roleLabel")} />
                {errors.roleLabel ? (
                  <small className="field-error">Enter a valid job title.</small>
                ) : null}
              </label>
            </div>
            <div className="form-grid">
              <label>
                Campus
                <select {...register("branchId")}>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
                {errors.branchId ? (
                  <small className="field-error">Choose an active campus.</small>
                ) : null}
              </label>
              <label>
                Joining date
                <input readOnly type="date" {...register("joinedOn")} />
                <small className="field-help">
                  Preserved with attendance and contract history.
                </small>
              </label>
            </div>
            <label>
              Working schedule
              <select
                aria-invalid={Boolean(errors.shiftTemplateId)}
                {...register("shiftTemplateId")}
              >
                <option value="">Choose a schedule</option>
                {availableShifts.map((shift) => (
                  <option key={shift.id} value={shift.id}>
                    {shift.name}
                  </option>
                ))}
              </select>
              {errors.shiftTemplateId ? (
                <small className="field-error">Choose an available working schedule.</small>
              ) : availableShifts.length === 0 ? (
                <small className="field-error">
                  This campus has no working schedule. Choose a different campus.
                </small>
              ) : null}
            </label>
            <div className="form-grid">
              <label>
                Phone
                <input aria-invalid={Boolean(errors.phone)} type="tel" {...register("phone")} />
                {errors.phone ? (
                  <small className="field-error">Use no more than 32 characters.</small>
                ) : null}
              </label>
              <label>
                Work email
                <input
                  aria-invalid={Boolean(errors.workEmail)}
                  type="email"
                  {...register("workEmail")}
                />
                {errors.workEmail ? (
                  <small className="field-error">Enter a valid email.</small>
                ) : null}
              </label>
            </div>
            <div className="form-grid salary-edit-grid">
              <label>
                Monthly base salary (PKR)
                <input
                  aria-invalid={Boolean(errors.baseSalaryPkr)}
                  min="0"
                  step="1"
                  type="number"
                  {...register("baseSalaryPkr")}
                />
                {errors.baseSalaryPkr ? (
                  <small className="field-error">Enter a valid non-negative salary.</small>
                ) : null}
              </label>
              <label>
                Salary effective from
                <input
                  aria-invalid={Boolean(errors.salaryEffectiveOn)}
                  min={person?.joinedOn}
                  type="date"
                  {...register("salaryEffectiveOn")}
                />
                {errors.salaryEffectiveOn ? (
                  <small className="field-error">Choose a valid effective date.</small>
                ) : null}
              </label>
            </div>
            <div className="dialog-assurance">
              <strong>Safe campus and salary changes</strong>
              <span>
                A campus move updates the default schedule. A salary change creates effective-dated
                contract history instead of overwriting old payroll evidence.
              </span>
            </div>
            {errorMessage ? (
              <p className="form-error" ref={errorRef} role="alert" tabIndex={-1}>
                {errorMessage}
              </p>
            ) : null}
            <div className="dialog-actions">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button disabled={busy} type="submit">
                {busy ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const lifecycleSchema = z.object({
  effectiveOn: z.string().min(1, "Choose an effective date."),
  reason: z.string().trim().min(4, "Enter a short reason.").max(240)
});
type LifecycleValues = z.infer<typeof lifecycleSchema>;

function LifecycleDialog({
  person,
  busy,
  errorMessage,
  onOpenChange,
  onSubmit
}: {
  person: StaffDirectoryPerson | null;
  busy: boolean;
  errorMessage: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: LifecycleValues) => Promise<void>;
}) {
  const restoring = person?.employmentStatus === "exited";
  const earliestDate = person
    ? restoring
      ? (person.exitedOn ?? person.joinedOn)
      : person.joinedOn
    : undefined;
  const errorRef = useRef<HTMLParagraphElement>(null);
  const {
    register,
    reset,
    handleSubmit,
    setError,
    formState: { errors }
  } = useForm<LifecycleValues>({ resolver: zodResolver(lifecycleSchema) });
  useEffect(() => {
    if (person)
      reset({
        effectiveOn: todayValue(),
        reason: restoring ? "Returning to active employment" : "Employment completed"
      });
  }, [person, reset, restoring]);
  useEffect(() => {
    if (errorMessage) errorRef.current?.focus();
  }, [errorMessage]);

  async function submitLifecycle(values: LifecycleValues) {
    if (!earliestDate || values.effectiveOn < earliestDate || values.effectiveOn > todayValue()) {
      setError("effectiveOn", {
        message: restoring
          ? "Choose a return date from the employment end date through today."
          : "Choose a last working date from the joining date through today."
      });
      return;
    }
    await onSubmit(values);
  }
  return (
    <Dialog.Root onOpenChange={onOpenChange} open={Boolean(person)}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content lifecycle-dialog">
          <div className="dialog-heading">
            <span className="icon-frame">
              {restoring ? <RotateCcw size={18} /> : <UserRoundMinus size={18} />}
            </span>
            <div>
              <Dialog.Title>{restoring ? "Restore employment" : "End employment"}</Dialog.Title>
              <Dialog.Description>{person?.fullName}</Dialog.Description>
            </div>
            <Dialog.Close className="icon-button" aria-label="Close">
              <X size={18} />
            </Dialog.Close>
          </div>
          <form className="operations-form" onSubmit={handleSubmit(submitLifecycle)}>
            <label>
              {restoring ? "Return date" : "Last working date"}
              <input
                aria-invalid={Boolean(errors.effectiveOn)}
                max={todayValue()}
                min={earliestDate}
                type="date"
                {...register("effectiveOn")}
              />
              {errors.effectiveOn ? (
                <small className="field-error">{errors.effectiveOn.message}</small>
              ) : null}
            </label>
            <label>
              Reason
              <textarea rows={3} {...register("reason")} />
              {errors.reason ? (
                <small className="field-error">{errors.reason.message}</small>
              ) : null}
            </label>
            <div className="person-history-note">
              <ShieldCheck size={18} />
              <span>
                <strong>No historical records are deleted</strong>
                <small>
                  Attendance, leave, payroll, contracts, and audit evidence remain available.
                </small>
              </span>
            </div>
            {errorMessage ? (
              <p className="form-error" ref={errorRef} role="alert" tabIndex={-1}>
                {errorMessage}
              </p>
            ) : null}
            <div className="dialog-actions">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button disabled={busy} type="submit">
                {busy ? "Saving…" : restoring ? "Restore person" : "End employment"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
