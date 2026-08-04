import { ArrowRight, CheckCircle2, CircleAlert, Landmark } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Button, StatusBadge } from "@nizamhq/ui";
import type { PayrollReadiness } from "@nizamhq/data";

export function PayrollReadinessCard({ payroll }: { payroll: PayrollReadiness }) {
  const { t } = useTranslation();
  const resolvedPercent =
    payroll.totalDays === 0 ? 0 : Math.round((payroll.resolvedDays / payroll.totalDays) * 100);
  const configured = Boolean(payroll.periodId);
  const ready = configured && payroll.blockingCases === 0 && !payroll.isStale;
  const payrollDestination = configured ? `/app/payroll/${payroll.periodId}` : "/app/payroll";

  return (
    <section className="payroll-readiness">
      <div className="payroll-readiness__heading">
        <span className="icon-frame">
          <Landmark size={19} aria-hidden="true" />
        </span>
        <div>
          <span className="eyebrow">{t("today.payrollReadiness")}</span>
          <h2>{payroll.label}</h2>
        </div>
        <StatusBadge tone={ready ? "positive" : configured ? "warning" : "neutral"}>
          {configured ? (ready ? t("today.ready") : t("today.needsResolution")) : "Setup required"}
        </StatusBadge>
      </div>
      <div className="payroll-readiness__progress">
        <div>
          <span>
            {configured
              ? t("today.daysResolved", {
                  resolved: payroll.resolvedDays,
                  total: payroll.totalDays
                })
              : "Create the first payroll period to begin"}
          </span>
          <strong>{resolvedPercent}%</strong>
        </div>
        <span className="progress-track">
          <span style={{ width: `${resolvedPercent}%` }} />
        </span>
      </div>
      <div className="payroll-readiness__footer">
        <span className={payroll.blockingCases > 0 ? "blocking-copy" : "ready-copy"}>
          {payroll.blockingCases > 0 ? (
            <CircleAlert size={16} aria-hidden="true" />
          ) : (
            <CheckCircle2 size={16} aria-hidden="true" />
          )}
          {configured
            ? t("today.blockingCases", { count: payroll.blockingCases })
            : "No payroll period configured"}
        </span>
        <Button asChild variant="secondary" size="compact">
          <Link to={payrollDestination}>
            {t("common.open")}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
