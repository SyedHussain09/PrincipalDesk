import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.110.9";
import { z } from "npm:zod@4.4.3";
import { readSupabasePublishableKey, readSupabaseSecretKey } from "../_shared/env.ts";
import { corsHeaders, errorResponse, jsonResponse } from "../_shared/http.ts";

const reportKeys = [
  "daily_attendance",
  "monthly_attendance",
  "late_departure",
  "absence",
  "missing_punch",
  "leave",
  "payroll_summary",
  "payroll_detail",
  "adjustment_ledger",
  "payment_status",
  "contract_history",
  "audit"
] as const;

const filtersSchema = z
  .object({
    branchId: z.uuid().optional(),
    dateFrom: z.iso.date().optional(),
    dateTo: z.iso.date().optional()
  })
  .refine((value) => !value.dateFrom || !value.dateTo || value.dateFrom <= value.dateTo, {
    message: "invalid_date_range"
  });

const requestSchema = z.object({
  tenantId: z.uuid(),
  reportKey: z.enum(reportKeys),
  format: z.literal("csv"),
  filters: filtersSchema.default({})
});

type ReportKey = (typeof reportKeys)[number];
type Filters = z.infer<typeof filtersSchema>;
type ExportRow = Record<string, unknown>;
type PageResponse = { data: unknown; error: unknown | null };

const exportPageSize = 1000;
const maximumExportRows = 50_000;

function csvValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text =
    typeof value === "object"
      ? JSON.stringify(value)
      : value instanceof Date
        ? value.toISOString()
        : String(value);
  // CSV files are commonly opened in spreadsheet software. Treat formula-like
  // cell prefixes as plain text, including values hidden behind whitespace.
  if (/^\s*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(rows: ExportRow[]): string {
  const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  if (columns.length === 0) return "No records\r\n";
  return [
    columns.map(csvValue).join(","),
    ...rows.map((row) => columns.map((column) => csvValue(row[column])).join(","))
  ].join("\r\n");
}

function normalizeRows(value: unknown): ExportRow[] {
  return z.array(z.record(z.string(), z.unknown())).parse(value);
}

function currentDateInTimezone(timezone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value;
  const year = part("year");
  const month = part("month");
  const day = part("day");
  if (!year || !month || !day) throw new Error("business_date_unavailable");
  return `${year}-${month}-${day}`;
}

async function collectPages(
  readPage: (from: number, to: number) => PromiseLike<PageResponse>
): Promise<ExportRow[]> {
  const rows: ExportRow[] = [];
  // Read one page beyond the limit so an export containing exactly the
  // supported maximum succeeds while a larger result is rejected explicitly.
  for (let from = 0; from <= maximumExportRows; from += exportPageSize) {
    const response = await readPage(from, from + exportPageSize - 1);
    if (response.error) throw response.error;
    const page = normalizeRows(response.data);
    if (rows.length + page.length > maximumExportRows) {
      throw new Error("report_row_limit_exceeded");
    }
    rows.push(...page);
    if (page.length < exportPageSize) return rows;
  }
  throw new Error("report_row_limit_exceeded");
}

function applyDateRange<
  T extends { gte: (column: string, value: string) => T; lte: (column: string, value: string) => T }
>(query: T, column: string, filters: Filters): T {
  let result = query;
  if (filters.dateFrom) result = result.gte(column, filters.dateFrom);
  if (filters.dateTo) result = result.lte(column, filters.dateTo);
  return result;
}

async function rowsForReport(
  client: SupabaseClient,
  tenantId: string,
  reportKey: ReportKey,
  filters: Filters
): Promise<ExportRow[]> {
  if (["daily_attendance", "monthly_attendance", "late_departure", "absence"].includes(reportKey)) {
    let query = client
      .from("attendance_days")
      .select(
        "local_date,status,first_check_in,last_check_out,worked_minutes,late_minutes,early_departure_minutes,calculation_version,staff(full_name,staff_code),branches(name),attendance_exceptions(kind,state,severity,payroll_impacting)"
      )
      .eq("tenant_id", tenantId)
      .order("local_date", { ascending: false })
      .order("id");
    if (filters.branchId) query = query.eq("branch_id", filters.branchId);
    query = applyDateRange(query, "local_date", filters);
    if (reportKey === "daily_attendance" && !filters.dateFrom && !filters.dateTo) {
      const { data: tenant, error: tenantError } = await client
        .from("tenants")
        .select("timezone")
        .eq("id", tenantId)
        .single();
      if (tenantError) throw tenantError;
      const timezone = z.object({ timezone: z.string() }).parse(tenant).timezone;
      const businessDate = currentDateInTimezone(timezone);
      query = query.eq("local_date", businessDate);
    }
    if (reportKey === "late_departure") {
      query = query.in("status", ["late_within_grace", "late_beyond_grace", "missing_check_out"]);
    }
    if (reportKey === "absence") query = query.eq("status", "absent");
    return collectPages((from, to) => query.range(from, to));
  }

  if (reportKey === "missing_punch") {
    let query = client
      .from("attendance_exceptions")
      .select(
        "local_date,kind,title,explanation,state,severity,payroll_impacting,staff(full_name,staff_code),branches(name)"
      )
      .eq("tenant_id", tenantId)
      .in("kind", ["missing_check_in", "missing_check_out"])
      .order("local_date", { ascending: false })
      .order("id");
    if (filters.branchId) query = query.eq("branch_id", filters.branchId);
    query = applyDateRange(query, "local_date", filters);
    return collectPages((from, to) => query.range(from, to));
  }

  if (reportKey === "leave") {
    let query = client
      .from("leave_requests")
      .select(
        "starts_on,ends_on,day_fraction,requested_days,reason,state,submitted_at,decided_at,decision_note,staff!inner(full_name,staff_code,branch_id),leave_types(name,is_paid)"
      )
      .eq("tenant_id", tenantId)
      .is("archived_at", null)
      .order("starts_on", { ascending: false })
      .order("id");
    if (filters.branchId) query = query.eq("staff.branch_id", filters.branchId);
    query = applyDateRange(query, "starts_on", filters);
    return collectPages((from, to) => query.range(from, to));
  }

  if (reportKey === "payroll_summary") {
    return collectPages((from, to) =>
      client
        .from("payroll_runs")
        .select(
          "run_number,state,is_stale,generated_at,approved_at,locked_at,totals,payroll_periods(label,starts_on,ends_on,pay_date)"
        )
        .eq("tenant_id", tenantId)
        .order("generated_at", { ascending: false })
        .order("id")
        .range(from, to)
    );
  }

  if (reportKey === "payroll_detail") {
    let query = client
      .from("payroll_items")
      .select(
        "base_salary_paisa,gross_paisa,deductions_paisa,net_paisa,warning_count,attendance_snapshot,calculation_snapshot,staff!inner(full_name,staff_code,branch_id),payroll_runs(run_number,state,payroll_periods(label,starts_on,ends_on))"
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .order("id");
    if (filters.branchId) query = query.eq("staff.branch_id", filters.branchId);
    return collectPages((from, to) => query.range(from, to));
  }

  if (reportKey === "adjustment_ledger") {
    let query = client
      .from("payroll_adjustments")
      .select(
        "kind,code,label,amount_paisa,state,explanation,source_type,evidence,approved_at,rejected_at,decision_note,staff!inner(full_name,staff_code,branch_id),payroll_runs(run_number,state)"
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .order("id");
    if (filters.branchId) query = query.eq("staff.branch_id", filters.branchId);
    return collectPages((from, to) => query.range(from, to));
  }

  if (reportKey === "payment_status") {
    let query = client
      .from("payment_records")
      .select(
        "amount_paisa,currency_code,method,payment_reference,paid_at,state,notes,payroll_items!inner(net_paisa,staff!inner(full_name,staff_code,branch_id)),payroll_runs(run_number,state)"
      )
      .eq("tenant_id", tenantId)
      .order("paid_at", { ascending: false })
      .order("id");
    if (filters.branchId) {
      query = query.eq("payroll_items.staff.branch_id", filters.branchId);
    }
    return collectPages((from, to) => query.range(from, to));
  }

  if (reportKey === "contract_history") {
    let query = client
      .from("employment_contracts")
      .select(
        "contract_reference,employment_type,starts_on,ends_on,base_salary_paisa,currency_code,payroll_divisor,weekly_hours,staff!inner(full_name,staff_code,branch_id)"
      )
      .eq("tenant_id", tenantId)
      .is("archived_at", null)
      .order("starts_on", { ascending: false })
      .order("id");
    if (filters.branchId) query = query.eq("staff.branch_id", filters.branchId);
    return collectPages((from, to) => query.range(from, to));
  }

  return collectPages((from, to) =>
    client
      .from("audit_logs")
      .select(
        "action,entity_table,entity_id,before_data,after_data,request_id,occurred_at,actor_id"
      )
      .eq("tenant_id", tenantId)
      .order("occurred_at", { ascending: false })
      .order("id")
      .range(from, to)
  );
}

Deno.serve(async (request) => {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (request.method !== "POST") return errorResponse("method_not_allowed", 405, requestId);
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return errorResponse("authentication_required", 401, requestId);
  }
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse("invalid_export_request", 422, requestId);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = readSupabasePublishableKey();
  const serviceKey = readSupabaseSecretKey();
  if (!url || !anonKey || !serviceKey) {
    return errorResponse("service_not_configured", 503, requestId);
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization, "x-request-id": requestId } },
    auth: { persistSession: false }
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return errorResponse("authentication_required", 401, requestId);

  const payload = parsed.data;
  const { data: createdJob, error: jobError } = await userClient.rpc("create_report_export_job", {
    p_tenant_id: payload.tenantId,
    p_report_key: payload.reportKey,
    p_format: payload.format,
    p_filters: payload.filters
  });
  if (jobError || !createdJob) {
    const status = jobError?.code === "42501" ? 403 : 422;
    return errorResponse(
      jobError?.code === "42501" ? "forbidden" : "export_request_rejected",
      status,
      requestId
    );
  }

  const job = z.object({ id: z.string() }).parse(createdJob);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  let storagePath: string | null = null;
  try {
    // Query with the caller's JWT so RLS remains an independent boundary. The
    // service client is reserved for private object storage and job completion.
    const rows = await rowsForReport(
      userClient,
      payload.tenantId,
      payload.reportKey,
      payload.filters
    );
    const filename = `${payload.reportKey.replaceAll("_", "-")}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    storagePath = `${payload.tenantId}/${userData.user.id}/${job.id}/${filename}`;
    const csv = `\uFEFF${toCsv(rows)}`;
    const { error: uploadError } = await admin.storage
      .from("report-private")
      .upload(storagePath, csv, { contentType: "text/csv", upsert: false });
    if (uploadError) throw uploadError;

    const expiresIn = 15 * 60;
    const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
    const { data: signed, error: signedError } = await admin.storage
      .from("report-private")
      .createSignedUrl(storagePath, expiresIn, { download: filename });
    if (signedError || !signed?.signedUrl) throw signedError ?? new Error("signed_url_missing");

    const { error: updateError } = await admin
      .from("export_jobs")
      .update({
        state: "ready",
        storage_path: storagePath,
        row_count: rows.length,
        expires_at: expiresAt
      })
      .eq("id", job.id)
      .eq("tenant_id", payload.tenantId);
    if (updateError) throw updateError;

    return jsonResponse(
      {
        export: {
          id: job.id,
          state: "ready",
          downloadUrl: signed.signedUrl,
          expiresAt,
          filename,
          rowCount: rows.length,
          format: "csv"
        },
        requestId
      },
      201
    );
  } catch (error) {
    if (storagePath) {
      const { error: cleanupError } = await admin.storage
        .from("report-private")
        .remove([storagePath]);
      if (cleanupError) {
        console.error("report export cleanup failed", {
          requestId,
          jobId: job.id,
          storagePath,
          error: cleanupError
        });
      }
    }
    await admin
      .from("export_jobs")
      .update({ state: "failed", expires_at: null })
      .eq("id", job.id)
      .eq("tenant_id", payload.tenantId);
    console.error("report export failed", { requestId, jobId: job.id, error });
    return errorResponse("export_generation_failed", 500, requestId);
  }
});
