import { ArrowRight, CircleAlert, Info } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import type { AttentionItem } from "@nizamhq/domain";
import { Button, StatusBadge } from "@nizamhq/ui";

export function AttentionCard({
  canDecide,
  items
}: {
  canDecide: boolean;
  items: AttentionItem[];
}) {
  const { t } = useTranslation();
  const primary = items[0];

  if (!primary) {
    return (
      <section className="attention-card attention-card--clear">
        <div className="attention-card__icon">
          <CircleAlert size={21} aria-hidden="true" />
        </div>
        <div>
          <span className="attention-card__label">{t("today.attentionTitle")}</span>
          <h2>{t("today.allClear")}</h2>
          <p>{t("today.noAttention")}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="attention-card">
      <div className="attention-card__top">
        <div className="attention-card__title">
          <span className="attention-card__icon">
            <CircleAlert size={21} aria-hidden="true" />
          </span>
          <div>
            <span className="attention-card__label">{t("today.attentionTitle")}</span>
            <h2>{t("today.attentionCount", { count: items.length })}</h2>
          </div>
        </div>
        <StatusBadge tone="danger">01 · Payroll blocking</StatusBadge>
      </div>
      <div className="attention-card__body">
        <div>
          <span className="attention-card__staff">{primary.staffName}</span>
          <h3>{primary.title}</h3>
          <p>{primary.explanation}</p>
          <span className="priority-reason">
            <Info size={14} aria-hidden="true" />
            <strong>{t("today.whyPriority")}:</strong> affects payroll readiness
          </span>
        </div>
        <Button asChild>
          <Link to={`/app/exceptions/${primary.id}`}>
            {canDecide ? t("common.review") : "View case"}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
