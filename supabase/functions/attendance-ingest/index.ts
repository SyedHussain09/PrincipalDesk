import { createClient } from "npm:@supabase/supabase-js@2.110.9";
import { z } from "npm:zod@4.4.3";
import { readSupabasePublishableKey, readSupabaseSecretKey } from "../_shared/env.ts";
import { corsHeaders, errorResponse, jsonResponse } from "../_shared/http.ts";

const payloadSchema = z.object({
  tenantId: z.uuid(),
  branchId: z.uuid(),
  connectionId: z.uuid().optional(),
  staffId: z.uuid(),
  eventType: z.enum(["check_in", "check_out", "break_start", "break_end"]),
  occurredAt: z.iso.datetime({ offset: true }),
  source: z.enum(["qr", "kiosk_pin", "manual", "import", "external_device", "offline_sync"]),
  idempotencyKey: z.string().min(16).max(160),
  deviceId: z.uuid().nullable().optional(),
  offlineCreatedAt: z.iso.datetime({ offset: true }).nullable().optional(),
  latitude: z.number().gte(-90).lte(90).nullable().optional(),
  longitude: z.number().gte(-180).lte(180).nullable().optional(),
  accuracyMeters: z.number().nonnegative().max(100_000).nullable().optional(),
  sourceReference: z.string().max(200).nullable().optional(),
  metadata: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .default({})
});

Deno.serve(async (request) => {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (request.method !== "POST") return errorResponse("method_not_allowed", 405, requestId);

  const parsed = payloadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse("invalid_attendance_event", 422, requestId);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = readSupabasePublishableKey();
  if (!url || !anonKey) return errorResponse("service_not_configured", 503, requestId);

  const payload = parsed.data;
  const authorization = request.headers.get("Authorization");
  const deviceToken = request.headers.get("x-device-token");
  let client;
  if (payload.source === "external_device") {
    const serviceKey = readSupabaseSecretKey();
    if (!serviceKey || !deviceToken || !payload.connectionId) {
      return errorResponse("device_authentication_required", 401, requestId);
    }
    client = createClient(url, serviceKey, { auth: { persistSession: false } });
    const digest = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(deviceToken)))
    )
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("");
    const { data: connection, error: connectionError } = await client
      .from("external_device_connections")
      .select("tenant_id,branch_id,scoped_credential_hash,is_active")
      .eq("id", payload.connectionId)
      .single();
    if (
      connectionError ||
      !connection?.is_active ||
      connection.tenant_id !== payload.tenantId ||
      connection.branch_id !== payload.branchId ||
      !constantTimeEqual(connection.scoped_credential_hash, digest)
    ) {
      return errorResponse("device_forbidden", 403, requestId);
    }
  } else {
    if (!authorization?.startsWith("Bearer ")) {
      return errorResponse("authentication_required", 401, requestId);
    }
    client = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization, "x-request-id": requestId } },
      auth: { persistSession: false }
    });
  }
  const { data, error } = await client.rpc("submit_attendance_event", {
    p_tenant_id: payload.tenantId,
    p_branch_id: payload.branchId,
    p_staff_id: payload.staffId,
    p_event_type: payload.eventType,
    p_occurred_at: payload.occurredAt,
    p_source: payload.source,
    p_idempotency_key: payload.idempotencyKey,
    p_device_id: payload.deviceId ?? null,
    p_offline_created_at: payload.offlineCreatedAt ?? null,
    p_latitude: payload.latitude ?? null,
    p_longitude: payload.longitude ?? null,
    p_accuracy_meters: payload.accuracyMeters ?? null,
    p_source_reference: payload.sourceReference ?? null,
    p_metadata: payload.metadata
  });
  if (error) {
    const status = error.code === "42501" ? 403 : error.code === "22023" ? 422 : 409;
    return errorResponse(`attendance_${error.code ?? "failed"}`, status, requestId);
  }
  return jsonResponse({ event: data, requestId }, 201);
});

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}
