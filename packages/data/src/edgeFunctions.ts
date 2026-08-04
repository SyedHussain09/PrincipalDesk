import type { SupabaseClient } from "@supabase/supabase-js";

export type EdgeFunctionRuntimeConfig = {
  readonly url: string;
  readonly anonKey: string;
};

type EdgeErrorPayload = {
  error?: unknown;
  requestId?: unknown;
};

export class EdgeFunctionInvocationError extends Error {
  readonly code: string;
  readonly requestId: string | null;

  constructor(code: string, requestId: string | null = null) {
    super(code);
    this.name = "EdgeFunctionInvocationError";
    this.code = code;
    this.requestId = requestId;
  }
}

function edgeErrorFrom(payload: unknown, fallback: string): EdgeFunctionInvocationError {
  if (typeof payload !== "object" || payload === null) {
    return new EdgeFunctionInvocationError(fallback);
  }
  const candidate = payload as EdgeErrorPayload;
  const code = typeof candidate.error === "string" ? candidate.error : fallback;
  const requestId = typeof candidate.requestId === "string" ? candidate.requestId : null;
  return new EdgeFunctionInvocationError(code, requestId);
}

/**
 * Invoke an authenticated Edge Function without SDK-only request headers.
 *
 * This keeps browser preflights compatible with previously deployed functions
 * while the shared server CORS policy remains the long-term source of truth.
 */
export async function invokeAuthenticatedEdgeFunction(
  client: SupabaseClient,
  runtime: EdgeFunctionRuntimeConfig,
  functionName: string,
  body: unknown
): Promise<unknown> {
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (sessionError || !accessToken) {
    throw new EdgeFunctionInvocationError("authentication_required");
  }

  const endpoint = new URL(
    `/functions/v1/${encodeURIComponent(functionName)}`,
    runtime.url.replace(/\/$/, "")
  );

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: runtime.anonKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });
  } catch {
    throw new EdgeFunctionInvocationError("edge_function_unreachable");
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw edgeErrorFrom(payload, `edge_function_http_${response.status}`);
  return payload;
}
