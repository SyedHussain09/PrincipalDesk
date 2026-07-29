import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthenticatedContext } from "../types";
import type { BranchOption } from "../types";

const membershipRowSchema = z.object({
  id: z.string(),
  tenant_id: z.string(),
  tenant_name: z.string(),
  branch_ids: z.array(z.string()),
  role_names: z.array(z.string()),
  capabilities: z.array(z.string())
});

export async function fetchAuthenticatedContext(
  supabase: SupabaseClient
): Promise<AuthenticatedContext | null> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return null;

  const { data, error } = await supabase.from("my_memberships").select("*");
  if (error) throw new Error(`auth_context:${error.code ?? "query_failed"}`);

  const memberships = z.array(membershipRowSchema).parse(data);
  return {
    userId: userData.user.id,
    email: userData.user.email ?? "",
    fullName:
      typeof userData.user.user_metadata["full_name"] === "string"
        ? userData.user.user_metadata["full_name"]
        : (userData.user.email?.split("@")[0] ?? "Team member"),
    isPlatformAdmin: userData.user.app_metadata["platform_role"] === "admin",
    memberships: memberships.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id,
      tenantName: row.tenant_name,
      branchIds: row.branch_ids,
      roleNames: row.role_names,
      capabilities: row.capabilities
    }))
  };
}

const branchRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string()
});

export async function fetchMembershipBranches(
  supabase: SupabaseClient,
  tenantId: string,
  allowedBranchIds: readonly string[]
): Promise<BranchOption[]> {
  let query = supabase
    .from("branches")
    .select("id,name,code")
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .order("name");
  if (allowedBranchIds.length > 0) query = query.in("id", [...allowedBranchIds]);
  const { data, error } = await query;
  if (error) throw new Error(`branch_context:${error.code ?? "query_failed"}`);
  return z.array(branchRowSchema).parse(data);
}
