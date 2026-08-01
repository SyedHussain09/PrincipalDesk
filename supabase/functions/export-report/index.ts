import { createClient } from "npm:@supabase/supabase-js@2.110.9";
import { z } from "npm:zod@4.4.3";
import { readSupabasePublishableKey } from "../_shared/env.ts";
import { corsHeaders, errorResponse, jsonResponse } from "../_shared/http.ts";

const requestSchema = z.object({
  tenantId: z.uuid(),
  reportKey: z.enum([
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
  ]),
  format: z.enum(["csv", "xlsx", "pdf"]),
  filters: z.record(z.string(), z.unknown()).default({})
});

Deno.serve(async (request) => {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (request.method !== "POST") return errorResponse("method_not_allowed", 405, requestId);
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer "))
    return errorResponse("authentication_required", 401, requestId);
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse("invalid_export_request", 422, requestId);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = readSupabasePublishableKey();
  if (!url || !anonKey) return errorResponse("service_not_configured", 503, requestId);
  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization, "x-request-id": requestId } },
    auth: { persistSession: false }
  });
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) return errorResponse("authentication_required", 401, requestId);

  const payload = parsed.data;
  const { data, error } = await client
    .from("export_jobs")
    .insert({
      tenant_id: payload.tenantId,
      requested_by: userData.user.id,
      report_key: payload.reportKey,
      format: payload.format,
      filters: payload.filters
    })
    .select("id,state,created_at")
    .single();
  if (error)
    return errorResponse(
      error.code === "42501" ? "forbidden" : "export_queue_failed",
      403,
      requestId
    );
  return jsonResponse({ export: data, requestId }, 202);
});
