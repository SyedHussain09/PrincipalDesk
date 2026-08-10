import { ArrowRight, CalendarClock, CloudOff, FileCheck2 } from "lucide-react";
import { Link } from "react-router";
import type { AttentionItem, TodaySummary } from "@nizamhq/domain";

export function AttentionPanel({
  attention,
  canReviewAttendance,
  canReviewLeave,
  summary
}: {
  attention: AttentionItem[];
  canReviewAttendance: boolean;
  canReviewLeave: boolean;
  summary: TodaySummary;
}) {
  return (
    <aside className="attention-panel">
      <div className="attention-panel__heading">
        <span>Operational queue</span>
        <strong>{attention.length + summary.offlinePending}</strong>
      </div>
      <div className="queue-list">
        {canReviewLeave ? (
          <Link to="/app/leave">
            <span className="queue-icon queue-icon--brass">
              <CalendarClock size={17} />
            </span>
            <span>
              <strong>{summary.pendingLeave} leave decision</strong>
              <small>Begins today</small>
            </span>
            <ArrowRight size={15} />
          </Link>
        ) : null}
        {canReviewAttendance ? (
          <Link to="/app/exceptions">
            <span className="queue-icon queue-icon--green">
              <FileCheck2 size={17} />
            </span>
            <span>
              <strong>{summary.openCorrections} correction request</strong>
              <small>Evidence attached</small>
            </span>
            <ArrowRight size={15} />
          </Link>
        ) : null}
        <Link to="/app/attendance/live">
          <span className="queue-icon queue-icon--gray">
            <CloudOff size={17} />
          </span>
          <span>
            <strong>{summary.offlinePending} offline event</strong>
            <small>Awaiting verification</small>
          </span>
          <ArrowRight size={15} />
        </Link>
      </div>
      <div className="attention-panel__note">
        <strong>Calm control, not surveillance.</strong>
        <p>Priority is based on documented workflow impact, never a hidden risk score.</p>
      </div>
    </aside>
  );
}
