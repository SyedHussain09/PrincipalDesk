import { Download, FileBarChart2 } from "lucide-react";
import { Button } from "@nizamhq/ui";

export type OperationsReportKey = "daily_attendance" | "payroll_summary" | "leave" | "audit";

const reports: readonly {
  key: OperationsReportKey;
  name: string;
  description: string;
}[] = [
  {
    key: "daily_attendance",
    name: "Daily attendance",
    description: "Staff status, first arrival, last checkout, and open attendance exceptions."
  },
  {
    key: "payroll_summary",
    name: "Payroll summary",
    description: "Run totals and evidence state without exposing unnecessary personal detail."
  },
  {
    key: "leave",
    name: "Leave register",
    description: "Submitted dates, request state, and recorded management decisions."
  },
  {
    key: "audit",
    name: "Audit activity",
    description: "Accountable changes with actor, entity, and event time."
  }
];

export function ReportCatalogue({
  allowedKeys,
  branchName,
  busyKey,
  onExport
}: {
  allowedKeys: readonly OperationsReportKey[];
  branchName: string | null;
  busyKey: OperationsReportKey | null;
  onExport: (reportKey: OperationsReportKey) => void;
}) {
  const visibleReports = reports.filter((report) => allowedKeys.includes(report.key));
  return (
    <section className="module-workspace" aria-labelledby="report-catalogue-title">
      <div className="module-workspace__heading">
        <span className="icon-frame">
          <FileBarChart2 size={19} aria-hidden="true" />
        </span>
        <div>
          <span className="eyebrow">Private report catalogue</span>
          <h2 id="report-catalogue-title">Choose the report you need</h2>
          <p>Each button requests its named report and opens the secure download when ready.</p>
        </div>
      </div>
      {visibleReports.length === 0 ? (
        <p className="payroll-control__empty">
          No report type is available to this role and access scope.
        </p>
      ) : (
        <div className="report-card-grid">
          {visibleReports.map((report) => (
            <article key={report.key}>
              <FileBarChart2 size={18} aria-hidden="true" />
              <div>
                <strong>{report.name}</strong>
                <p>{report.description}</p>
                <p>
                  Scope:{" "}
                  {report.key === "daily_attendance" || report.key === "leave"
                    ? (branchName ?? "Selected campus")
                    : "All campuses in this organization"}
                </p>
              </div>
              <Button
                disabled={busyKey !== null}
                onClick={() => onExport(report.key)}
                size="compact"
                variant="secondary"
              >
                <Download size={15} aria-hidden="true" />
                {busyKey === report.key ? "Preparing…" : `Export ${report.name} CSV`}
              </Button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
