import {
  ArrowUpRight,
  ClipboardCheck,
  Landmark,
  ShieldCheck,
  UserRoundPlus,
  UsersRound
} from "lucide-react";
import { Link } from "react-router";
import type { TodaySummary } from "@nizamhq/domain";
import type { PayrollReadiness } from "@nizamhq/data";

function percentage(value: number, total: number) {
  return total === 0 ? 0 : Math.min(100, Math.round((value / total) * 100));
}

export function PrincipalCommandDeck({
  summary,
  payroll,
  attentionCount,
  canAddPerson,
  canCaptureAttendance,
  canReviewAttention,
  canViewPayroll
}: {
  summary: TodaySummary;
  payroll: PayrollReadiness;
  attentionCount: number;
  canAddPerson: boolean;
  canCaptureAttendance: boolean;
  canReviewAttention: boolean;
  canViewPayroll: boolean;
}) {
  const attendancePercent = percentage(summary.present, summary.expected);
  const payrollPercent = percentage(payroll.resolvedDays, payroll.totalDays);
  const payrollDestination = payroll.periodId ? `/app/payroll/${payroll.periodId}` : "/app/payroll";

  return (
    <section className="command-deck" aria-labelledby="command-deck-title">
      <div className="command-deck__intro">
        <span className="command-deck__seal" aria-hidden="true">
          <ShieldCheck size={22} />
        </span>
        <div>
          <span className="command-deck__kicker">Principal control desk</span>
          <h2 id="command-deck-title">The whole staff day, at a glance.</h2>
          <p>
            Priority decisions are surfaced first. Routine records stay ready when you need them.
          </p>
        </div>
      </div>

      <div className="command-deck__signals">
        <div className="command-signal">
          <div>
            <span>Attendance coverage</span>
            <strong>{attendancePercent}%</strong>
          </div>
          <span
            aria-label={`${attendancePercent}% attendance coverage`}
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={attendancePercent}
            className="command-signal__track"
            role="progressbar"
          >
            <span style={{ width: `${attendancePercent}%` }} />
          </span>
          <small>
            {summary.present} of {summary.expected} verified
          </small>
        </div>
        {canViewPayroll ? (
          <div className="command-signal command-signal--brass">
            <div>
              <span>Payroll evidence</span>
              <strong>{payrollPercent}%</strong>
            </div>
            <span
              aria-label={`${payrollPercent}% payroll evidence resolved`}
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={payrollPercent}
              className="command-signal__track"
              role="progressbar"
            >
              <span style={{ width: `${payrollPercent}%` }} />
            </span>
            <small>
              {payroll.periodId
                ? `${payroll.blockingCases} blocking case`
                : "Set up the first payroll period"}
            </small>
          </div>
        ) : null}
      </div>

      <nav className="command-deck__actions" aria-label="Quick management actions">
        {canAddPerson ? (
          <Link to="/app/people?compose=staff">
            <UserRoundPlus size={17} aria-hidden="true" />
            <span>
              <strong>Add person</strong>
              <small>Teacher or employee</small>
            </span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        ) : null}
        <Link to="/app/attendance/live">
          <ClipboardCheck size={17} aria-hidden="true" />
          <span>
            <strong>Attendance</strong>
            <small>{canCaptureAttendance ? "Capture and verify" : "View live status"}</small>
          </span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
        {canReviewAttention ? (
          <Link to="/app/exceptions">
            <UsersRound size={17} aria-hidden="true" />
            <span>
              <strong>{attentionCount} decisions</strong>
              <small>Review priority</small>
            </span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        ) : null}
        {canViewPayroll ? (
          <Link to={payrollDestination}>
            <Landmark size={17} aria-hidden="true" />
            <span>
              <strong>Payroll</strong>
              <small>Open readiness</small>
            </span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        ) : null}
      </nav>
    </section>
  );
}
