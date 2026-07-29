import { AlertTriangle, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@nizamhq/ui";

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <section className="error-state" role="alert">
      <span className="icon-frame icon-frame--danger">
        <AlertTriangle size={20} aria-hidden="true" />
      </span>
      <div>
        <h2>{t("common.errorTitle")}</h2>
        <p>We could not refresh this view. No changes were made.</p>
      </div>
      <Button variant="secondary" onClick={onRetry}>
        <RotateCcw size={16} aria-hidden="true" />
        {t("common.retry")}
      </Button>
    </section>
  );
}
