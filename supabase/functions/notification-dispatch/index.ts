import { createClient } from "npm:@supabase/supabase-js@2.110.9";
import { corsHeaders, errorResponse, jsonResponse } from "../_shared/http.ts";
import { readSupabaseSecretKey } from "../_shared/env.ts";

Deno.serve(async (request) => {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (request.method !== "POST") return errorResponse("method_not_allowed", 405, requestId);
  if (request.headers.get("x-cron-secret") !== Deno.env.get("CRON_SHARED_SECRET")) {
    return errorResponse("forbidden", 403, requestId);
  }
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = readSupabaseSecretKey();
  if (!url || !serviceKey) return errorResponse("service_not_configured", 503, requestId);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: deliveries, error } = await admin
    .from("notification_deliveries")
    .select("id,channel,provider,attempt_count")
    .eq("state", "queued")
    .lte("next_attempt_at", new Date().toISOString())
    .limit(50);
  if (error) return errorResponse("notification_queue_failed", 500, requestId);

  // Provider adapters intentionally suppress unconfigured external channels; in-app delivery is immediate.
  const ids =
    deliveries
      ?.filter((delivery) => delivery.channel === "in_app")
      .map((delivery) => delivery.id) ?? [];
  if (ids.length > 0) {
    await admin
      .from("notification_deliveries")
      .update({ state: "delivered", delivered_at: new Date().toISOString() })
      .in("id", ids);
  }
  return jsonResponse({ examined: deliveries?.length ?? 0, delivered: ids.length, requestId });
});
