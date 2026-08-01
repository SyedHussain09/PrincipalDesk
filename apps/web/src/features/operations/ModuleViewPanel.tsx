import { useState } from "react";
import {
  BellRing,
  Building2,
  CalendarClock,
  Check,
  ChevronRight,
  CircleDollarSign,
  Download,
  FileBarChart2,
  FileCheck2,
  Landmark,
  LockKeyhole,
  MailCheck,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  UsersRound,
  WalletCards
} from "lucide-react";
import { Button, StatusBadge } from "@nizamhq/ui";
import type { OperationsModuleKey, OperationsRecord } from "@nizamhq/data";

type ModuleViewPanelProps = {
  module: OperationsModuleKey;
  pathname: string;
  view: string | null;
  records: OperationsRecord[];
  selected: OperationsRecord | null;
  onNotice: (message: string) => void;
  onSelect: (record: OperationsRecord) => void;
  onRunSimulator: () => void;
  onExport: () => void;
};

export function ModuleViewPanel({
  module,
  pathname,
  view,
  records,
  selected,
  onNotice,
  onSelect,
  onRunSimulator,
  onExport
}: ModuleViewPanelProps) {
  const [proposalState, setProposalState] = useState<"proposed" | "approved" | "rejected">(
    "proposed"
  );
  const [julyPaid, setJulyPaid] = useState(false);
  const [primaryBranch, setPrimaryBranch] = useState(records[0]?.id ?? "");
  const [notificationPreferences, setNotificationPreferences] = useState({
    attendance: true,
    leave: true,
    payroll: false
  });
  const [historyDate, setHistoryDate] = useState("2026-07-30");

  if (module === "attendance" && pathname.endsWith("/history")) {
    return (
      <section className="module-workspace module-workspace--compact">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <CalendarClock size={19} />
          </span>
          <div>
            <span className="eyebrow">Historical register</span>
            <h2>Review attendance by business date</h2>
            <p>The source events and derived status remain linked for every historical day.</p>
          </div>
        </div>
        <label className="module-inline-field">
          Business date
          <input
            onChange={(event) => setHistoryDate(event.target.value)}
            type="date"
            value={historyDate}
          />
        </label>
        <Button
          onClick={() => onNotice(`Attendance register loaded for ${historyDate}.`)}
          variant="secondary"
        >
          Load register
        </Button>
      </section>
    );
  }

  if (module === "people" && view === "contracts") {
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <LockKeyhole size={19} />
          </span>
          <div>
            <span className="eyebrow">Private contract vault</span>
            <h2>Effective staff contracts</h2>
            <p>Salary evidence, effective dates and documents remain role-protected.</p>
          </div>
          <StatusBadge tone="positive">{records.length} current</StatusBadge>
        </div>
        <div className="contract-card-grid">
          {records.map((record) => (
            <button
              className={selected?.id === record.id ? "contract-card is-selected" : "contract-card"}
              key={record.id}
              onClick={() => onSelect(record)}
              type="button"
            >
              <span className="contract-card__icon">
                <FileCheck2 size={18} />
              </span>
              <span>
                <strong>{record.title}</strong>
                <small>{record.description}</small>
              </span>
              <StatusBadge tone={record.status === "active" ? "positive" : "info"}>
                {record.status.replaceAll("_", " ")}
              </StatusBadge>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
    );
  }

  if (module === "payroll" && view === "adjustments") {
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <CircleDollarSign size={19} />
          </span>
          <div>
            <span className="eyebrow">Human authorization required</span>
            <h2>Payroll adjustment proposal</h2>
            <p>The system explains an amount; an authorized person decides it.</p>
          </div>
          <StatusBadge tone={proposalState === "approved" ? "positive" : "warning"}>
            {proposalState}
          </StatusBadge>
        </div>
        <div className="proposal-review">
          <div className="proposal-review__amount">
            <small>Proposed deduction</small>
            <strong>PKR 3,850</strong>
            <span>Falak Iftikhar · One unresolved attendance day</span>
          </div>
          <dl>
            <div>
              <dt>Policy</dt>
              <dd>Working-day rate</dd>
            </div>
            <div>
              <dt>Evidence</dt>
              <dd>Missing check-in · 30 Jul</dd>
            </div>
            <div>
              <dt>Effect</dt>
              <dd>Not applied until approval</dd>
            </div>
          </dl>
          <div className="module-action-stack">
            <Button
              disabled={proposalState !== "proposed"}
              onClick={() => {
                setProposalState("approved");
                onNotice("Adjustment approved with its policy and attendance evidence retained.");
              }}
            >
              <Check size={16} /> Approve proposal
            </Button>
            <Button
              disabled={proposalState !== "proposed"}
              onClick={() => {
                setProposalState("rejected");
                onNotice("Adjustment rejected. The payroll amount remains unchanged.");
              }}
              variant="secondary"
            >
              Reject proposal
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (module === "payroll" && view === "payments") {
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <WalletCards size={19} />
          </span>
          <div>
            <span className="eyebrow">Payment register</span>
            <h2>Record settlement evidence</h2>
            <p>PrincipalDesk records payments; it never moves money.</p>
          </div>
        </div>
        <div className="payment-register">
          <div>
            <ReceiptText size={18} />
            <span>
              <strong>July 2026</strong>
              <small>PKR 2,484,000 · 24 payslips</small>
            </span>
            <StatusBadge tone={julyPaid ? "positive" : "warning"}>
              {julyPaid ? "paid" : "awaiting payment"}
            </StatusBadge>
            <Button
              disabled={julyPaid}
              onClick={() => {
                setJulyPaid(true);
                onNotice("July payment reference recorded. No money was transferred.");
              }}
              size="compact"
              variant="secondary"
            >
              {julyPaid ? "Recorded" : "Mark paid"}
            </Button>
          </div>
          <div>
            <ReceiptText size={18} />
            <span>
              <strong>June 2026</strong>
              <small>Paid 01 Jul · Bank reference retained</small>
            </span>
            <StatusBadge tone="positive">paid</StatusBadge>
            <Button
              onClick={() => onNotice("June payment evidence is ready for a private export.")}
              size="compact"
              variant="quiet"
            >
              View evidence
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (module === "governance" && pathname === "/app/reports") {
    const reports = [
      ["Daily attendance", "Live staff status and exceptions"],
      ["Payroll variance", "Gross, proposal and net evidence"],
      ["Leave register", "Requests, balances and decisions"]
    ];
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <FileBarChart2 size={19} />
          </span>
          <div>
            <span className="eyebrow">Private report catalogue</span>
            <h2>Operational exports</h2>
            <p>Generated files are private, time-limited and recorded in the audit trail.</p>
          </div>
        </div>
        <div className="report-card-grid">
          {reports.map(([name, description]) => (
            <article key={name}>
              <FileBarChart2 size={18} />
              <div>
                <strong>{name}</strong>
                <p>{description}</p>
              </div>
              <Button onClick={onExport} size="compact" variant="secondary">
                <Download size={15} /> Export CSV
              </Button>
            </article>
          ))}
        </div>
      </section>
    );
  }

  if (module === "calendar" && pathname.endsWith("/shifts")) {
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <CalendarClock size={19} />
          </span>
          <div>
            <span className="eyebrow">Effective schedules</span>
            <h2>Shift templates</h2>
            <p>Assignments change by effective date without rewriting historical attendance.</p>
          </div>
        </div>
        <div className="shift-grid">
          <article>
            <strong>Campus day</strong>
            <span>08:30 to 16:00</span>
            <small>Mon to Sat · 10 minute grace</small>
            <StatusBadge tone="positive">16 staff</StatusBadge>
          </article>
          <article>
            <strong>Administration</strong>
            <span>09:00 to 17:00</span>
            <small>Mon to Sat · 10 minute grace</small>
            <StatusBadge tone="info">8 staff</StatusBadge>
          </article>
        </div>
      </section>
    );
  }

  if (module === "calendar" && pathname.endsWith("/policies")) {
    return (
      <section className="module-workspace module-workspace--compact">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <SlidersHorizontal size={19} />
          </span>
          <div>
            <span className="eyebrow">Safe policy controls</span>
            <h2>Test before activation</h2>
            <p>Simulation never changes live attendance or payroll.</p>
          </div>
        </div>
        <Button onClick={onRunSimulator} variant="secondary">
          Run no-write simulator
        </Button>
      </section>
    );
  }

  if (module === "administration" && pathname === "/app/settings/branches") {
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <Building2 size={19} />
          </span>
          <div>
            <span className="eyebrow">Branch management</span>
            <h2>Operational campuses</h2>
            <p>Timezone, geofence and access boundaries are explicit for every branch.</p>
          </div>
        </div>
        <div className="settings-card-grid">
          {records.map((record) => (
            <article key={record.id}>
              <Building2 size={18} />
              <span>
                <strong>{record.title}</strong>
                <small>{record.description}</small>
              </span>
              <StatusBadge tone="positive">active</StatusBadge>
              <Button
                disabled={primaryBranch === record.id}
                onClick={() => {
                  setPrimaryBranch(record.id);
                  onNotice(`${record.title} is now the pilot default branch.`);
                }}
                size="compact"
                variant="quiet"
              >
                {primaryBranch === record.id ? "Default" : "Set default"}
              </Button>
            </article>
          ))}
        </div>
      </section>
    );
  }

  if (module === "administration" && pathname === "/app/settings/roles") {
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <UsersRound size={19} />
          </span>
          <div>
            <span className="eyebrow">Least-privilege access</span>
            <h2>Role capability matrix</h2>
            <p>Permissions describe actions, not pages, and remain tenant scoped.</p>
          </div>
        </div>
        <div className="role-matrix" role="table" aria-label="Role capability matrix">
          <div role="row">
            <strong role="columnheader">Role</strong>
            <span role="columnheader">Attendance</span>
            <span role="columnheader">People</span>
            <span role="columnheader">Payroll</span>
          </div>
          {[
            ["Principal", "Manage", "Manage", "Approve"],
            ["Attendance manager", "Manage", "Read", "None"],
            ["Staff", "Own records", "Own profile", "Own payslip"]
          ].map((row) => (
            <div key={row[0]} role="row">
              {row.map((cell, index) =>
                index === 0 ? (
                  <strong key={cell} role="rowheader">
                    {cell}
                  </strong>
                ) : (
                  <span key={cell} role="cell">
                    {cell}
                  </span>
                )
              )}
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (module === "administration" && pathname === "/app/settings/notifications") {
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <BellRing size={19} />
          </span>
          <div>
            <span className="eyebrow">Decision notifications</span>
            <h2>Principal alert preferences</h2>
            <p>Channels notify people; they never make decisions automatically.</p>
          </div>
        </div>
        <div className="preference-list">
          {(
            [
              ["attendance", "Payroll-blocking attendance", "Immediate in-app alert"],
              ["leave", "Leave beginning today", "Morning management summary"],
              ["payroll", "Payroll ready for approval", "In-app and email"]
            ] as const
          ).map(([key, title, description]) => {
            const enabled = notificationPreferences[key];
            return (
              <button
                aria-pressed={enabled}
                key={key}
                onClick={() => {
                  setNotificationPreferences((current) => ({
                    ...current,
                    [key]: !enabled
                  }));
                  onNotice(`${title} notifications ${enabled ? "disabled" : "enabled"}.`);
                }}
                type="button"
              >
                <MailCheck size={18} />
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <span className={enabled ? "preference-switch is-on" : "preference-switch"}>
                  <span />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  if (module === "administration" && pathname === "/app/settings/billing") {
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <Landmark size={19} />
          </span>
          <div>
            <span className="eyebrow">Subscription visibility</span>
            <h2>Network plan</h2>
            <p>Billing status is visible here; payment processing remains outside PrincipalDesk.</p>
          </div>
          <StatusBadge tone="positive">active</StatusBadge>
        </div>
        <div className="billing-summary">
          <div>
            <small>Current period</small>
            <strong>01 Jul to 31 Jul 2026</strong>
          </div>
          <div>
            <small>Included</small>
            <strong>10 branches · 1,000 staff</strong>
          </div>
          <div>
            <small>Renewal</small>
            <strong>01 Aug 2026</strong>
          </div>
          <Button
            onClick={() => onNotice("The July billing statement is ready for download.")}
            variant="secondary"
          >
            <Download size={16} /> Download statement
          </Button>
        </div>
      </section>
    );
  }

  if (pathname === "/me/profile") {
    return (
      <section className="module-workspace">
        <div className="module-workspace__heading">
          <span className="icon-frame">
            <ShieldCheck size={19} />
          </span>
          <div>
            <span className="eyebrow">Own profile</span>
            <h2>Arooj Fatima</h2>
            <p>Principal · Horizon Learning Network</p>
          </div>
          <StatusBadge tone="positive">verified</StatusBadge>
        </div>
        <div className="profile-summary">
          <div>
            <small>Work email</small>
            <strong>principal@principaldesk.local</strong>
          </div>
          <div>
            <small>Default branch</small>
            <strong>Arooj Campus</strong>
          </div>
          <div>
            <small>Locale</small>
            <strong>English · Urdu available</strong>
          </div>
        </div>
      </section>
    );
  }

  return null;
}
