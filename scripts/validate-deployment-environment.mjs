const failures = [];

function requiredValue(key) {
  const value = process.env[key]?.trim() ?? "";
  if (!value || /replace|your_|placeholder/i.test(value)) {
    failures.push(`${key} is missing or still a placeholder`);
  }
  return value;
}

const supabaseUrl = requiredValue("VITE_SUPABASE_URL");
const publishableKey = requiredValue("VITE_SUPABASE_ANON_KEY");
const siteUrl = requiredValue("VITE_PUBLIC_SITE_URL");
requiredValue("VITE_APP_VERSION");

if (!["staging", "production"].includes(process.env.VITE_APP_ENV ?? "")) {
  failures.push("VITE_APP_ENV must equal staging or production");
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

if (failures.length > 0) {
  console.error("PrincipalDesk deployment environment failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("PrincipalDesk deployment environment confirmed.");
