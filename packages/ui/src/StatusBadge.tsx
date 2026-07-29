import type { ReactNode } from "react";

type StatusBadgeProps = {
  children: ReactNode;
  tone?: "positive" | "warning" | "danger" | "neutral" | "info";
  dot?: boolean;
};

export function StatusBadge({ children, tone = "neutral", dot = false }: StatusBadgeProps) {
  return (
    <span className={`status-badge status-badge--${tone}`}>
      {dot ? <span aria-hidden="true" className="status-badge__dot" /> : null}
      {children}
    </span>
  );
}
