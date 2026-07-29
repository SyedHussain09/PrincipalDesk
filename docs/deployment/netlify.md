# Netlify deployment

Create distinct staging and production sites. Build command is `pnpm --filter @nizamhq/web build`; publish directory is `apps/web/dist`. The root `netlify.toml` provides the SPA rewrite, security headers, and cache policy.

Configure only public client values:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_APP_ENV`
- `VITE_APP_VERSION`
- `VITE_DEMO_MODE=false`

Use Node 24 and `PNPM_VERSION=11.9.0`. Do not add private tokens to `VITE_` values. Supabase function secrets stay in Supabase.

Before production promotion, verify CSP against the production Supabase hostname, PWA manifest/service worker, 360-pixel layout, Urdu RTL, auth redirects, deep-link fallback, immutable assets, source-map access policy, and error monitoring. A Netlify rollback can restore the prior web bundle but cannot undo a database migration.
