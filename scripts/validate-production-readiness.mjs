import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvironmentFile() {
  const index = process.argv.indexOf("--env-file");
  if (index === -1) return;
  const requestedPath = process.argv[index + 1];
  if (!requestedPath) throw new Error("--env-file requires a path");
  const absolutePath = resolve(requestedPath);
  if (!existsSync(absolutePath)) throw new Error(`Environment file not found: ${requestedPath}`);

  for (const rawLine of readFileSync(absolutePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    const value = line
      .slice(separator + 1)
      .trim()
      .replace(/^(['"])(.*)\1$/, "$2");
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvironmentFile();

const failures = [];
const requireValue = (key) => {
  const value = process.env[key]?.trim() ?? "";
  if (!value || /replace|your_|placeholder/i.test(value)) {
    failures.push(`${key} is missing or still a placeholder`);
  }
  return value;
};
const requireTrue = (key) => {
  if (process.env[key] !== "true") failures.push(`${key} must be explicitly confirmed as true`);
};

const supabaseUrl = requireValue("VITE_SUPABASE_URL");
const publishableKey = requireValue("VITE_SUPABASE_ANON_KEY");
const siteUrl = requireValue("VITE_PUBLIC_SITE_URL");
const supportEmail = requireValue("PRODUCTION_SUPPORT_EMAIL");
const securityEmail = requireValue("PRODUCTION_SECURITY_EMAIL");
requireValue("VITE_APP_VERSION");

if (process.env.VITE_APP_ENV !== "production") {
  failures.push("VITE_APP_ENV must equal production");
}
if (process.env.VITE_DEMO_MODE !== "false") {
  failures.push("VITE_DEMO_MODE must equal false");
}
if (supabaseUrl && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
  failures.push("VITE_SUPABASE_URL must be a hosted Supabase project URL");
}
if (publishableKey && publishableKey.length < 32) {
  failures.push("VITE_SUPABASE_ANON_KEY is too short to be a valid publishable/anon key");
}
if (siteUrl && !/^https:\/\/[a-z0-9-]+\.netlify\.app$/i.test(siteUrl)) {
  failures.push("VITE_PUBLIC_SITE_URL must use the confirmed Netlify subdomain");
}
for (const [key, value] of [
  ["PRODUCTION_SUPPORT_EMAIL", supportEmail],
  ["PRODUCTION_SECURITY_EMAIL", securityEmail]
]) {
  if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    failures.push(`${key} must be a valid email address`);
  }
}

for (const key of [
  "PRODUCTION_LEGAL_APPROVED",
  "PRODUCTION_SMTP_CONFIRMED",
  "PRODUCTION_BACKUPS_CONFIRMED",
  "PRODUCTION_RESTORE_DRILL_CONFIRMED",
  "PRODUCTION_MONITORING_CONFIRMED",
  "PRODUCTION_WHATSAPP_VERIFIED",
  "PRODUCTION_WINDOWS_SIGNING_CONFIRMED",
  "PRODUCTION_WINDOWS_CLEAN_DEVICE_CONFIRMED",
  "PRODUCTION_ANDROID_SIGNING_CONFIRMED",
  "PRODUCTION_ANDROID_CLEAN_DEVICE_CONFIRMED"
]) {
  requireTrue(key);
}

for (const file of [
  "netlify.toml",
  "apps/web/dist/index.html",
  "apps/web/dist/manifest.webmanifest",
  "apps/web/dist/sw.js",
  "supabase/migrations/202607300005_commercial_operations.sql",
  "supabase/migrations/202607300006_release_distribution.sql",
  "supabase/migrations/202608010008_privileged_mfa_enforcement.sql",
  "supabase/migrations/202608050015_password_only_account_access.sql",
  "supabase/migrations/202608040012_production_system_role_catalogue.sql",
  "supabase/migrations/202608050013_bootstrap_tenant_workspaces.sql",
  "supabase/functions/invite-tenant-owner/index.ts",
  "apps/web/public/releases/latest.json",
  "docs/operations/backup-restore.md",
  "docs/operations/incident-response.md",
  "docs/operations/monitoring.md",
  "docs/operations/customer-lifecycle.md",
  "docs/deployment/delivery-model.md",
  "docs/deployment/release-checklist.md"
]) {
  if (!existsSync(resolve(file))) failures.push(`Required release artifact is missing: ${file}`);
}

const releaseManifestPath = resolve("apps/web/public/releases/latest.json");
if (existsSync(releaseManifestPath)) {
  try {
    const release = JSON.parse(readFileSync(releaseManifestPath, "utf8"));
    if (release.available !== true) failures.push("Signed Android release is not published");
    if (release.version !== process.env.VITE_APP_VERSION) {
      failures.push("Android release version must match VITE_APP_VERSION");
    }
    if (!Number.isInteger(release.versionCode) || release.versionCode < 1) {
      failures.push("Android release versionCode must be a positive integer");
    }
    if (!/^https:\/\//i.test(release.downloadUrl ?? "")) {
      failures.push("Android release download URL must use HTTPS");
    }
    if (!/^[a-f0-9]{64}$/.test(release.sha256 ?? "")) {
      failures.push("Android release SHA-256 is missing or invalid");
    }
    if (!Number.isInteger(release.sizeBytes) || release.sizeBytes < 1) {
      failures.push("Android release file size is missing or invalid");
    }
    if (!release.releasedAt || Number.isNaN(Date.parse(release.releasedAt))) {
      failures.push("Android release timestamp is missing or invalid");
    }
  } catch {
    failures.push("Android release manifest is not valid JSON");
  }
}

if (existsSync(resolve("apps/web/dist"))) {
  const publicSourceMaps = readdirSync(resolve("apps/web/dist"), { recursive: true }).filter(
    (entry) => String(entry).endsWith(".map")
  );
  if (publicSourceMaps.length > 0) {
    failures.push("Production bundle contains public source maps");
  }
}

if (failures.length > 0) {
  console.error("PrincipalDesk production readiness failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(
  "PrincipalDesk production readiness confirmed: environment, legal, SMTP, security, monitoring, " +
    "backup, WhatsApp, password-only role security, Windows/Android signing, clean-device tests, and release " +
    "artifacts are approved."
);
