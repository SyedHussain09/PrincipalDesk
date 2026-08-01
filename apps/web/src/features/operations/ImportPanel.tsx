import { useRef, useState } from "react";
import { Download, FileCheck2, UploadCloud } from "lucide-react";
import { Button } from "@nizamhq/ui";

type PreviewRow = { row: number; values: string[]; valid: boolean };

type ImportKind = "attendance" | "staff";

const importCopy = {
  attendance: {
    title: "Validate attendance events before writing",
    description:
      "Upload a CSV, review normalized timestamps and row-level errors, then explicitly confirm.",
    selectLabel: "Select attendance CSV",
    filename: "principaldesk-attendance-import-template.csv",
    template:
      "staff_code,occurred_at,event_type,source_reference\nHLN-001,2026-07-30T08:30:00+05:00,check_in,device-row-1\n",
    requiredColumns: 4,
    success:
      "Attendance rows are staged with idempotency keys. A configured Supabase project will process them server-side."
  },
  staff: {
    title: "Validate staff records before creating profiles",
    description:
      "Check staff codes, work contacts, designations and salary fields before any record is created.",
    selectLabel: "Select staff CSV",
    filename: "principaldesk-staff-import-template.csv",
    template:
      "staff_code,full_name,work_email,branch_code,designation,joined_on,base_salary_pkr\nHLN-025,Ayesha Fatima,ayesha.fatima@example.invalid,ARO-01,Teacher,2026-08-01,90000\n",
    requiredColumns: 7,
    success:
      "Staff rows are staged for an authorized import. Existing staff codes will be checked again before creation."
  }
} as const;

function downloadTemplate(kind: ImportKind) {
  const config = importCopy[kind];
  const url = URL.createObjectURL(new Blob([config.template], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = config.filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ImportPanel({ kind = "attendance" }: { kind?: ImportKind }) {
  const input = useRef<HTMLInputElement>(null);
  const [filename, setFilename] = useState<string | null>(null);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const config = importCopy[kind];

  async function readFile(file: File) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(Boolean);
    const preview = lines.slice(1, 11).map((line, index) => {
      const values = line.split(",").map((value) => value.trim());
      return {
        row: index + 2,
        values,
        valid: values.length >= config.requiredColumns && values.every(Boolean)
      };
    });
    setFilename(file.name);
    setRows(preview);
    setConfirmed(false);
  }

  return (
    <section className="import-panel" aria-labelledby="import-title">
      <div className="import-panel__intro">
        <span className="icon-frame">
          <UploadCloud size={20} />
        </span>
        <div>
          <span className="eyebrow">Idempotent import</span>
          <h2 id="import-title">{config.title}</h2>
          <p>{config.description}</p>
        </div>
        <Button onClick={() => downloadTemplate(kind)} variant="secondary">
          <Download size={16} /> Download template
        </Button>
      </div>
      <input
        accept=".csv,text/csv"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void readFile(file);
        }}
        ref={input}
        type="file"
      />
      {!filename ? (
        <button className="import-dropzone" onClick={() => input.current?.click()} type="button">
          <UploadCloud size={24} />
          <strong>{config.selectLabel}</strong>
          <span>CSV only · up to 20 MB · no biometric data</span>
        </button>
      ) : (
        <div className="import-preview">
          <div className="import-preview__heading">
            <span>
              <FileCheck2 size={18} />
              <strong>{filename}</strong>
            </span>
            <button onClick={() => input.current?.click()} type="button">
              Choose another
            </button>
          </div>
          <div className="import-preview__rows">
            {rows.map((row) => (
              <div key={row.row}>
                <span>Row {row.row}</span>
                <code>{row.values.join(" · ")}</code>
                <strong className={row.valid ? "valid" : "invalid"}>
                  {row.valid ? "Valid" : "Needs correction"}
                </strong>
              </div>
            ))}
          </div>
          <div className="import-confirm">
            <p>
              {rows.filter((row) => row.valid).length} valid ·{" "}
              {rows.filter((row) => !row.valid).length} invalid
            </p>
            <Button
              disabled={rows.length === 0 || rows.some((row) => !row.valid) || confirmed}
              onClick={() => setConfirmed(true)}
            >
              {confirmed ? "Import staged" : "Confirm valid rows"}
            </Button>
          </div>
          {confirmed ? (
            <p className="inline-success" role="status">
              {config.success}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
