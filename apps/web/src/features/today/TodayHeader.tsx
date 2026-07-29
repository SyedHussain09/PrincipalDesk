import { CircleDot } from "lucide-react";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "@nizamhq/ui";
import type { ConnectionState } from "./useTodayWorkspace";

export function TodayHeader({
  connectionState,
  lastUpdatedAt
}: {
  connectionState: ConnectionState;
  lastUpdatedAt: string;
}) {
  const { t, i18n } = useTranslation();
  const dateLabel = new Intl.DateTimeFormat(i18n.language === "ur" ? "ur-PK" : "en-PK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Karachi"
  }).format(new Date());
  const timeLabel = new Intl.DateTimeFormat(i18n.language === "ur" ? "ur-PK" : "en-PK", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Karachi"
  }).format(new Date(lastUpdatedAt));
  const label =
    connectionState === "pilot"
      ? "Local pilot"
      : connectionState === "live"
        ? t("common.live")
        : connectionState === "syncing"
          ? t("common.syncing")
          : t("common.offline");

  return (
    <header className="today-heading">
      <div>
        <span className="eyebrow">{t("today.eyebrow")}</span>
        <div className="today-heading__title">
          <h1>{t("today.title")}</h1>
          <span>{dateLabel}</span>
        </div>
      </div>
      <div className="today-heading__sync" aria-live="polite">
        <StatusBadge
          tone={
            connectionState === "live"
              ? "positive"
              : connectionState === "offline"
                ? "danger"
                : "neutral"
          }
        >
          <CircleDot size={13} aria-hidden="true" />
          {label}
        </StatusBadge>
        <small>{t("common.lastUpdated", { time: timeLabel })}</small>
      </div>
    </header>
  );
}
