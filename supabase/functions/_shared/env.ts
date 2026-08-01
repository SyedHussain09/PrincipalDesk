type KeyMap = Record<string, unknown>;

function readMappedKey(variableName: string): string | null {
  const rawValue = Deno.env.get(variableName);
  if (!rawValue) return null;

  try {
    const parsed: unknown = JSON.parse(rawValue);
    if (typeof parsed === "string" && parsed.trim()) return parsed.trim();
    if (typeof parsed !== "object" || parsed === null) return null;

    const keyMap = parsed as KeyMap;
    const defaultKey = keyMap["default"];
    if (typeof defaultKey === "string" && defaultKey.trim()) return defaultKey.trim();

    const firstKey = Object.values(keyMap).find(
      (value): value is string => typeof value === "string" && value.trim().length > 0
    );
    return firstKey?.trim() ?? null;
  } catch {
    return rawValue.trim() || null;
  }
}

export function readSupabasePublishableKey(): string | null {
  return readMappedKey("SUPABASE_PUBLISHABLE_KEYS") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? null;
}

export function readSupabaseSecretKey(): string | null {
  return readMappedKey("SUPABASE_SECRET_KEYS") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? null;
}
