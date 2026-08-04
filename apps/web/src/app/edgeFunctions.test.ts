import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EdgeFunctionInvocationError, invokeAuthenticatedEdgeFunction } from "@nizamhq/data";

const runtime = {
  url: "https://project-ref.supabase.co",
  anonKey: "public-anon-key"
};

function authenticatedClient(): SupabaseClient {
  return {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: "session-access-token" } },
        error: null
      })
    }
  } as unknown as SupabaseClient;
}

afterEach(() => vi.unstubAllGlobals());

describe("invokeAuthenticatedEdgeFunction", () => {
  it("sends only headers allowed by the deployed Edge Function preflight", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ userId: "user-1" }), {
        status: 201,
        headers: { "Content-Type": "application/json" }
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      invokeAuthenticatedEdgeFunction(authenticatedClient(), runtime, "invite-tenant-owner", {
        tenantId: "tenant-1"
      })
    ).resolves.toEqual({ userId: "user-1" });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [endpoint, request] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(endpoint.toString()).toBe(
      "https://project-ref.supabase.co/functions/v1/invite-tenant-owner"
    );
    expect(request.headers).toEqual({
      Authorization: "Bearer session-access-token",
      apikey: "public-anon-key",
      "Content-Type": "application/json"
    });
    expect(request.headers).not.toHaveProperty("X-Client-Info");
  });

  it("preserves the safe server error code and request reference", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ error: "platform_admin_mfa_required", requestId: "request-123" }),
            { status: 403, headers: { "Content-Type": "application/json" } }
          )
        )
    );

    try {
      await invokeAuthenticatedEdgeFunction(
        authenticatedClient(),
        runtime,
        "invite-tenant-owner",
        {}
      );
      throw new Error("expected invitation failure");
    } catch (error) {
      expect(error).toBeInstanceOf(EdgeFunctionInvocationError);
      expect(error).toMatchObject({
        code: "platform_admin_mfa_required",
        requestId: "request-123"
      });
    }
  });
});
