import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export type PublicSupabaseConfig = {
  url: string;
  anonKey: string;
};

export function hasSupabaseConfig(
  config: Partial<PublicSupabaseConfig>
): config is PublicSupabaseConfig {
  return Boolean(
    config.url &&
    config.anonKey &&
    !config.anonKey.includes("replace-with") &&
    config.url.startsWith("http")
  );
}

export function getSupabaseClient(config: PublicSupabaseConfig): SupabaseClient {
  client ??= createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    },
    realtime: {
      params: { eventsPerSecond: 10 }
    }
  });
  return client;
}
