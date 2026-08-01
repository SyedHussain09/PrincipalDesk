import { z } from "zod";

const environmentSchema = z.enum(["local", "staging", "production"]);

const rawEnvironment = import.meta.env.VITE_APP_ENV ?? "local";
const environment = environmentSchema.parse(rawEnvironment);
const demoMode = import.meta.env.VITE_DEMO_MODE === "true";
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";
const publicSiteUrl = import.meta.env.VITE_PUBLIC_SITE_URL?.trim() ?? window.location.origin;
const appVersion = z
  .string()
  .trim()
  .min(1)
  .catch("0.1.0")
  .parse(import.meta.env.VITE_APP_VERSION);

if (environment === "production") {
  if (demoMode) throw new Error("production_demo_mode_forbidden");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
    throw new Error("production_supabase_url_required");
  }
  if (supabaseAnonKey.length < 32 || /replace|your_|placeholder/i.test(supabaseAnonKey)) {
    throw new Error("production_supabase_publishable_key_required");
  }
  if (!/^https:\/\/[a-z0-9-]+\.netlify\.app$/i.test(publicSiteUrl)) {
    throw new Error("production_netlify_site_url_required");
  }
}

export const runtimeConfig = {
  environment,
  appVersion,
  demoMode,
  publicSiteUrl,
  supabase: {
    url: supabaseUrl,
    anonKey: supabaseAnonKey
  }
} as const;
