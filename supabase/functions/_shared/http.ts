export const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "http://localhost:5173",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-retry-count, x-device-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  Vary: "Origin"
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" }
  });
}

export function errorResponse(code: string, status: number, requestId: string): Response {
  return jsonResponse({ error: code, requestId }, status);
}
