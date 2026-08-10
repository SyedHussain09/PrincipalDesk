import { createClient, type User } from "npm:@supabase/supabase-js@2.110.9";
import { z } from "npm:zod@4.4.3";
import { readSupabasePublishableKey, readSupabaseSecretKey } from "../_shared/env.ts";
import { corsHeaders, errorResponse, jsonResponse } from "../_shared/http.ts";

const requestSchema = z.object({
  tenantId: z.uuid(),
  fullName: z.string().trim().min(2).max(120),
  email: z.email().max(254)
});

async function findUserByEmail(admin: ReturnType<typeof createClient>, email: string) {
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 1000) return null;
  }
  throw new Error("owner_directory_scan_limit");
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
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const payload = parsed.data;
  const email = payload.email.toLowerCase();
  const redirectTo = `${publicSiteUrl}/accept-invite`;
  let invitedUser: User | null = null;
  let userWasCreated = false;
  try {
    invitedUser = await findUserByEmail(admin, email);
  } catch {
    return errorResponse("owner_directory_unavailable", 503, requestId);
  }

  if (invitedUser) {
    // Existing and previously invited accounts receive a fresh one-time
    // recovery link through the configured Supabase SMTP provider. This makes
    // resend idempotent without creating duplicate authentication identities.
    const delivery = createClient(url, anonKey, { auth: { persistSession: false } });
    const { error: resendError } = await delivery.auth.resetPasswordForEmail(email, {
      redirectTo
    });
    if (resendError) return errorResponse("owner_invitation_failed", 409, requestId);
  } else {
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: payload.fullName },
      redirectTo
    });
    if (inviteError || !invited.user) {
      return errorResponse("owner_invitation_failed", 409, requestId);
    }
    invitedUser = invited.user;
    userWasCreated = true;
  }

  const { error: attachError } = await admin.rpc("attach_invited_tenant_owner", {
    p_tenant_id: payload.tenantId,
    p_user_id: invitedUser.id,
    p_full_name: payload.fullName,
    p_actor_id: userData.user.id
  });
  if (attachError) {
    if (userWasCreated) {
      await admin.auth.admin.deleteUser(invitedUser.id).catch(() => undefined);
    }
    return errorResponse("owner_access_setup_failed", 500, requestId);
  }

  return jsonResponse(
    {
      userId: invitedUser.id,
      tenantId: payload.tenantId,
      email,
      delivery: userWasCreated ? "invite" : "recovery",
      requestId
    },
    201
  );
});
