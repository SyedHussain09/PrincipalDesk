# Netlify deployment

Create the production site at `principaldesk.netlify.app`. The root `netlify.toml` validates the
deployment environment, builds the web app, publishes `apps/web/dist`, and provides the SPA rewrite,
security headers, and cache policy. A deploy fails safely when any required production variable is
absent or still a placeholder.

Configure only public client values:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_APP_ENV`
- `VITE_APP_VERSION`
- `VITE_DEMO_MODE=false`
- `VITE_PUBLIC_SITE_URL=https://<chosen-name>.netlify.app`

Use Node 24 and `PNPM_VERSION=11.9.0`. Do not add private tokens to `VITE_` values. Supabase function secrets stay in Supabase.

Before production promotion, verify CSP against the production Supabase hostname, PWA
manifest/service worker, 360-pixel layout, Urdu RTL, auth redirects, deep-link fallback, immutable
assets, absence of public source maps, and error monitoring. Run the protected production-readiness
validator described in `release-checklist.md`. A Netlify rollback can restore the prior web bundle
but cannot undo a database migration.
