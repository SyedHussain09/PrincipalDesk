import { createClient } from "npm:@supabase/supabase-js@2.110.9";
import { z } from "npm:zod@4.4.3";
import { readSupabasePublishableKey, readSupabaseSecretKey } from "../_shared/env.ts";
import { corsHeaders, errorResponse, jsonResponse } from "../_shared/http.ts";

const requestSchema = z.object({
  tenantId: z.uuid(),
  fullName: z.string().trim().min(2).max(120),
  email: z.email().max(254)
});

function readAssuranceLevel(token: string): string | null {
  try {
    const encodedPayload = token.split(".")[1];
    if (!encodedPayload) return null;
    const normalized = encodedPayload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const payload: unknown = JSON.parse(atob(padded));
    if (typeof payload !== "object" || payload === null || !("aal" in payload)) return null;
    return typeof payload.aal === "string" ? payload.aal : null;
  } catch {
    return null;
  }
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
  if (!parsed.success) return errorResponse("invalid_owner_invitation", 422, requestId);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = readSupabasePublishableKey();
  const serviceKey = readSupabaseSecretKey();
  const publicSiteUrl = (Deno.env.get("PUBLIC_SITE_URL") ?? "http://127.0.0.1:5173").replace(
    /\/$/,
    ""
  );
  if (!url || !anonKey || !serviceKey) {
    return errorResponse("service_not_configured", 503, requestId);
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization, "x-request-id": requestId } },
    auth: { persistSession: false }
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user || userData.user.app_metadata["platform_role"] !== "admin") {
    return errorResponse("platform_admin_required", 403, requestId);
  }
  const token = authorization.slice("Bearer ".length);
  if (readAssuranceLevel(token) !== "aal2") {
    return errorResponse("platform_admin_mfa_required", 403, requestId);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const payload = parsed.data;
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
    payload.email.toLowerCase(),
    {
      data: { full_name: payload.fullName },
      redirectTo: `${publicSiteUrl}/accept-invite`
    }
  );
  if (inviteError || !invited.user) {
    return errorResponse("owner_invitation_failed", 409, requestId);
  }

  const { error: attachError } = await admin.rpc("attach_invited_tenant_owner", {
    p_tenant_id: payload.tenantId,
    p_user_id: invited.user.id,
    p_full_name: payload.fullName,
    p_actor_id: userData.user.id
  });
  if (attachError) {
    await admin.auth.admin.deleteUser(invited.user.id).catch(() => undefined);
    return errorResponse("owner_access_setup_failed", 500, requestId);
  }

  return jsonResponse(
    {
      userId: invited.user.id,
      tenantId: payload.tenantId,
      email: payload.email.toLowerCase(),
      requestId
    },
    201
  );
});
