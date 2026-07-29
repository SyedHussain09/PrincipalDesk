import { useTranslation } from "react-i18next";
import type { TodaySummary } from "@nizamhq/domain";

export function SummaryStrip({ summary }: { summary: TodaySummary }) {
  const { t } = useTranslation();
  const items = [
    { key: "expected", value: summary.expected, tone: "neutral" },
    { key: "present", value: summary.present, tone: "positive" },
    { key: "late", value: summary.late, tone: "warning" },
    { key: "absent", value: summary.absent, tone: "danger" },
    { key: "onLeave", value: summary.onLeave, tone: "info" }
  ] as const;

  return (
    <section className="summary-strip" aria-label="Today summary">
      {items.map((item) => (
        <div className={`summary-item summary-item--${item.tone}`} key={item.key}>
          <span>{t(`today.${item.key}`)}</span>
          <strong>{item.value}</strong>
        </div>
      ))}
    </section>
  );
}
