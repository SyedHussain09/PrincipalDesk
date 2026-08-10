import { AlertCircle, ArrowRight, CheckCircle2, Clock3, Palmtree } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Avatar, StatusBadge } from "@nizamhq/ui";
import type { AttendanceStatus, StaffTodayStatus } from "@nizamhq/domain";

function statusTone(
  status: AttendanceStatus
): "positive" | "warning" | "danger" | "neutral" | "info" {
  if (status === "present") return "positive";
  if (status.startsWith("late")) return "warning";
  if (status === "on_leave" || status === "holiday" || status === "weekly_off") return "info";
  if (status.startsWith("missing") || status === "absent") return "danger";
  return "neutral";
}

function StatusIcon({ status }: { status: AttendanceStatus }) {
  if (status === "present") return <CheckCircle2 size={15} aria-hidden="true" />;
  if (status.startsWith("late")) return <Clock3 size={15} aria-hidden="true" />;
  if (status === "on_leave") return <Palmtree size={15} aria-hidden="true" />;
  return <AlertCircle size={15} aria-hidden="true" />;
}

export function StaffStatusList({
  canOpenProfiles,
  staff
}: {
  canOpenProfiles: boolean;
  staff: StaffTodayStatus[];
}) {
  const { t, i18n } = useTranslation();
  const formatTime = (time: string | null) =>
    time
      ? new Intl.DateTimeFormat(i18n.language === "ur" ? "ur-PK" : "en-PK", {
          hour: "numeric",
          minute: "2-digit",
          timeZone: "Asia/Karachi"
        }).format(new Date(time))
      : t("today.noCheckIn");

  return (
    <section className="staff-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Current shift</span>
          <h2>{t("today.liveStatus")}</h2>
        </div>
        <Link to="/app/attendance/live">
          {t("today.viewAllStaff")}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <div className="staff-table" role="table" aria-label={t("today.liveStatus")}>
        <div className="staff-table__head" role="row">
          <span role="columnheader">{t("today.staffMember")}</span>
          <span role="columnheader">{t("today.status")}</span>
          <span role="columnheader">{t("today.checkIn")}</span>
          <span role="columnheader">Exceptions</span>
          <span aria-hidden="true" />
        </div>
        {staff.slice(0, 7).map((person) => {
          const content = (
            <>
              <span className="staff-person" role="cell">
                <Avatar name={person.fullName} />
                <span>
                  <strong>{person.fullName}</strong>
                  <small>
                    {person.roleLabel} · {person.staffCode}
                  </small>
                </span>
              </span>
              <span role="cell">
                <StatusBadge tone={statusTone(person.status)}>
                  <StatusIcon status={person.status} />
                  {t(`status.${person.status}`)}
                </StatusBadge>
              </span>
              <span className="staff-time" role="cell">
                {formatTime(person.firstCheckIn)}
              </span>
              <span role="cell">
                {person.exceptionCount > 0 ? (
                  <span className="exception-count">
                    <AlertCircle size={15} aria-hidden="true" />
                    {person.exceptionCount}
                  </span>
                ) : (
                  <span className="quiet-dash">None</span>
                )}
              </span>
              <span className="row-arrow" role="cell">
                {canOpenProfiles ? <ArrowRight size={16} aria-hidden="true" /> : null}
              </span>
            </>
          );
          return canOpenProfiles ? (
            <Link className="staff-row" key={person.id} role="row" to={`/app/people/${person.id}`}>
              {content}
            </Link>
          ) : (
            <div className="staff-row" key={person.id} role="row">
              {content}
            </div>
          );
        })}
      </div>
    </section>
  );
}
