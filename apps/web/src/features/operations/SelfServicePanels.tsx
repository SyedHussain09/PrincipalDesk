import { useMemo, useState } from "react";
import { Building2, CalendarDays, Mail, ShieldCheck, UserRound } from "lucide-react";
import { Button, StatusBadge } from "@nizamhq/ui";
import type { BranchOption, OperationsMetric, SelfServiceProfile } from "@nizamhq/data";

export type LeaveTypeOption = {
  id: string;
  name: string;
  allowsHalfDay: boolean;
  isPaid: boolean;
};

export type LeaveRequestValues = {
  leaveTypeId: string;
  startsOn: string;
  endsOn: string;
  dayFraction: 0.5 | 1;
  reason: string;
};

function inclusiveCalendarDays(startsOn: string, endsOn: string, dayFraction: 0.5 | 1) {
  const start = Date.parse(`${startsOn}T00:00:00Z`);
  const end = Date.parse(`${endsOn}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  const days = Math.floor((end - start) / 86_400_000) + 1;
  return days === 1 ? dayFraction : days;
}

export function LeaveRequestPanel({
  attachmentRequiredCount,
  busy,
  error,
  leaveTypes,
  onCancel,
  onSubmit
}: {
  attachmentRequiredCount: number;
  busy: boolean;
  error: string | null;
  leaveTypes: LeaveTypeOption[];
  onCancel: () => void;
  onSubmit: (values: LeaveRequestValues) => void;
}) {
  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id ?? "");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [dayFraction, setDayFraction] = useState<0.5 | 1>(1);
  const [reason, setReason] = useState("");
  const selectedType = leaveTypes.find((type) => type.id === leaveTypeId) ?? null;
  const requestedDays = inclusiveCalendarDays(startsOn, endsOn, dayFraction);
  const valid =
    leaveTypeId.length > 0 &&
    requestedDays > 0 &&
    reason.trim().length >= 8 &&
    (!startsOn || !endsOn || endsOn >= startsOn);

  return (
    <section className="self-service-form" aria-labelledby="leave-request-title">
      <div className="self-service-form__intro">
        <span className="eyebrow">Leave request</span>
        <h2 id="leave-request-title">Request time away</h2>
        <p>
          Submit the dates and reason once. Your manager sees the same request and its decision
          history.
        </p>
        {attachmentRequiredCount > 0 ? (
          <p className="self-service-form__availability" role="note">
            {attachmentRequiredCount} document-required leave type
            {attachmentRequiredCount === 1 ? " is" : "s are"} unavailable here until secure document
            upload is enabled. Contact your administrator for that request.
          </p>
        ) : null}
      </div>
      {leaveTypes.length === 0 ? (
        <div className="self-service-form__empty" role="status">
          <CalendarDays size={20} aria-hidden="true" />
          <div>
            <strong>No leave type is available</strong>
            <p>Ask an administrator to activate a leave type before submitting a request.</p>
          </div>
          <Button onClick={onCancel} variant="secondary">
            Close
          </Button>
        </div>
      ) : (
        <form
          className="self-service-form__grid"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) onSubmit({ leaveTypeId, startsOn, endsOn, dayFraction, reason });
          }}
        >
          <label>
            Leave type
            <select
              onChange={(event) => {
                setLeaveTypeId(event.target.value);
                const next = leaveTypes.find((type) => type.id === event.target.value);
                if (next && !next.allowsHalfDay) setDayFraction(1);
              }}
              value={leaveTypeId}
            >
              {leaveTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name} · {type.isPaid ? "paid" : "unpaid"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Starts on
            <input
              min={new Date().toISOString().slice(0, 10)}
              onChange={(event) => setStartsOn(event.target.value)}
              required
              type="date"
              value={startsOn}
            />
          </label>
          <label>
            Ends on
            <input
              min={startsOn || new Date().toISOString().slice(0, 10)}
              onChange={(event) => setEndsOn(event.target.value)}
              required
              type="date"
              value={endsOn}
            />
          </label>
          <label>
            Duration
            <select
              disabled={
                !selectedType?.allowsHalfDay || Boolean(startsOn && endsOn && startsOn !== endsOn)
              }
              onChange={(event) => setDayFraction(event.target.value === "0.5" ? 0.5 : 1)}
              value={dayFraction}
            >
              <option value="1">Full day</option>
              {selectedType?.allowsHalfDay ? <option value="0.5">Half day</option> : null}
            </select>
          </label>
          <label className="self-service-form__reason">
            Reason
            <textarea
              minLength={8}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Give your manager enough context to decide"
              required
              rows={3}
              value={reason}
            />
          </label>
          <div className="self-service-form__summary" aria-live="polite">
            <span>Requested duration</span>
            <strong>
              {requestedDays > 0 ? `${requestedDays} day${requestedDays === 1 ? "" : "s"}` : "—"}
            </strong>
            <small>Final working-day calculation follows your organization policy.</small>
          </div>
          {error ? (
            <p className="self-service-form__error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="self-service-form__actions">
            <Button onClick={onCancel} type="button" variant="secondary">
              Cancel
            </Button>
            <Button disabled={!valid || busy} type="submit">
              {busy ? "Submitting…" : "Submit leave request"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

export function SelfProfilePanel({
  branches,
  email,
  fullName,
  metrics,
  profile,
  roleNames,
  tenantName
}: {
  branches: BranchOption[];
  email: string;
  fullName: string;
  metrics: OperationsMetric[];
  profile: SelfServiceProfile | null;
  roleNames: string[];
  tenantName: string;
}) {
  const roleLabel =
    profile?.designation ??
    (roleNames.length > 0 ? roleNames.join(", ").replaceAll("_", " ") : "Member");
  const displayName = profile?.fullName ?? fullName;
  const displayTenant = profile?.tenantName ?? tenantName;
  const displayEmail = profile?.workEmail ?? email;
  const campusLabel =
    profile?.branchName ??
    (branches.length > 0 ? branches.map((branch) => branch.name).join(", ") : "No campus assigned");
  const summary = useMemo(
    () => metrics.map((metric) => `${metric.label}: ${metric.value}`).join(" · "),
    [metrics]
  );

  return (
    <section className="module-workspace self-profile" aria-labelledby="self-profile-title">
      <div className="module-workspace__heading">
        <span className="icon-frame">
          <ShieldCheck size={19} aria-hidden="true" />
        </span>
        <div>
          <span className="eyebrow">Signed-in account</span>
          <h2 id="self-profile-title">{displayName}</h2>
          <p>
            {roleLabel} · {displayTenant}
          </p>
        </div>
        <StatusBadge tone="positive">{profile?.employmentStatus ?? "authenticated"}</StatusBadge>
      </div>
      <dl className="self-profile__grid">
        <div>
          <dt>
            <Mail size={15} aria-hidden="true" /> Work email
          </dt>
          <dd>{displayEmail}</dd>
        </div>
        <div>
          <dt>
            <Building2 size={15} aria-hidden="true" /> Available campuses
          </dt>
          <dd>{campusLabel}</dd>
        </div>
        <div>
          <dt>
            <UserRound size={15} aria-hidden="true" /> Access role
          </dt>
          <dd>{profile ? `${roleLabel} · ${profile.staffCode}` : roleLabel}</dd>
        </div>
        <div>
          <dt>
            <CalendarDays size={15} aria-hidden="true" /> Personal record summary
          </dt>
          <dd>{summary || "No personal records yet"}</dd>
        </div>
      </dl>
      <p className="self-profile__privacy">
        These values come from your signed-in account and current organization workspace. Contact an
        administrator if an assignment is incorrect.
      </p>
    </section>
  );
}
