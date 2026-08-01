# PrincipalDesk production provider setup

This is the owner checklist for taking PrincipalDesk from a local pilot to a sellable multi-tenant
service. Do not paste passwords, service-role keys, access tokens, recovery codes, private signing
keys, or customer personal data into chat or source control.

## Step 1 - Create and connect the external accounts

### Netlify

1. Create or sign in to the [Netlify account](https://app.netlify.com/) that will own PrincipalDesk.
2. Create one production site from this repository.
3. Choose an available PrincipalDesk-style site name. The public address will be
   `https://<chosen-name>.netlify.app`; a custom `.com` domain is not required.
4. Keep the repository `netlify.toml` settings. They already build the web app, publish
   `apps/web/dist`, support client-side routes, add security headers, and cache versioned assets.
5. In [Netlify environment variables](https://docs.netlify.com/build/environment-variables/get-started/),
   add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_APP_ENV=production`
   - `VITE_APP_VERSION=<release version>`
   - `VITE_DEMO_MODE=false`
   - `VITE_PUBLIC_SITE_URL=https://<chosen-name>.netlify.app`

The Supabase browser key is intentionally a public client key. Database protection comes from
authentication and Row-Level Security. Never place a Supabase service-role key in a `VITE_`
variable.

### Supabase

1. Create a Supabase organization from the
   [Supabase dashboard](https://supabase.com/dashboard), owned by the PrincipalDesk owner.
2. Create one project: `principaldesk-production`.
3. Select the closest suitable option from the
   [current Supabase regions](https://supabase.com/docs/guides/platform/regions) before creating
   each project.
4. Obtain each Project URL and browser-safe anon/publishable key from its API settings.
5. Add the Netlify production URL to the authentication
   [Site URL and redirect URL list](https://supabase.com/docs/guides/auth/redirect-urls).
6. Configure invite-only authentication, verified email, SMTP,
   [database backups/PITR](https://supabase.com/docs/guides/platform/backups), and
   [platform-owner MFA](https://supabase.com/docs/guides/auth/auth-mfa) before live customer data
   is entered.
7. Run all repository migrations through the controlled deployment process. Keep database
   passwords and service-role credentials in provider/CI secrets, never in the web app.
8. Deploy the `invite-tenant-owner` Edge Function and set its protected `PUBLIC_SITE_URL` and
   `ALLOWED_ORIGIN` values to the final Netlify URL. Supabase supplies the function's built-in
   project credentials; never expose its service-role credential to the browser.
9. Create the first private platform-owner login and set
   `app_metadata.platform_role` to `admin` through a trusted server-side admin process. Do not use
   user-editable metadata for this role.

The confirmed initial tier is Free. The owner has chosen one hosted production project, with local
automated validation and a controlled fictional-data verification before customer activation. Free
does not include automatic backups and may pause after one week of inactivity, so the initial
launch needs tested off-site database/Storage exports. Upgrade the production organization before
claiming guaranteed non-pausing service or provider-managed daily backups.

### WhatsApp

The app is configured with `+92 326 1331555`, a public contact page, floating action, prefilled
sales/support messages, and a scannable QR code. Before release:

1. Confirm the number is active in WhatsApp or WhatsApp Business.
2. Open the generated contact link on a second phone.
3. Confirm the recipient and prefilled message are correct.
4. If the number changes, update the centralized `businessConfig` only.

### Monitoring and email

Before accepting paid customers:

1. Select an error-monitoring provider and create a production project.
2. Select an uptime monitor and check the Netlify home page and application availability.
3. Select the final public support/security email.
4. Configure transactional SMTP for invitations, password recovery, and security notifications.
5. Keep monitoring DSNs and SMTP secrets in protected provider environments only.

### Google Play and Android signing

Use the [Google Play account type](https://support.google.com/googleplay/android-developer/answer/13634885)
that matches the real owner identity and current business status, then complete Play Console
identity verification. A new personal account currently requires a
[closed test with 12 testers for 14 continuous days](https://support.google.com/googleplay/android-developer/answer/14151465)
before applying for production access. Create the
[Android upload key](https://developer.android.com/studio/publish/app-signing) locally, keep its
password and keystore in an encrypted backup, and expose only protected file/secret references to
the release build. Do not send the keystore or passwords through chat.

## Step 2 - What Codex completes after access is authorized

Provide only these non-secret facts in chat:

- Preferred Netlify site name, or permission to choose the closest available name
- Supabase production project reference/URL
- Selected Supabase region
- Final support/security email when ready
- Private email address to use for the first platform-owner login
- Monitoring provider names
- Google Play application ID confirmation (`pk.principaldesk.app` unless changed)

Then authorize the relevant provider login or CLI action on this computer. Codex can apply
migrations, configure the site, set non-secret variables, deploy the production bundle, verify
headers/routes/PWA behavior, prepare the signed Android build workflow, and produce release
evidence. Enter all secret values directly into provider dashboards or protected prompts.

Copy `.env.production.example` to a private file outside source control, replace its placeholders,
and set each confirmation to `true` only after the matching evidence exists. Run:

```bash
pnpm validate:production -- --env-file <protected-release-env-file>
```

The full evidence list is in `release-checklist.md`. A passing code build alone is not permission to
accept paid customer data.

## Release gate

PrincipalDesk is ready for paid live customer data only after:

- Production Supabase has migrations, RLS, invites, email, backups, and owner MFA
- Netlify production passes route, security-header, cache, and installability checks
- WhatsApp link and QR are verified on a real device
- Owner control is tested for organization creation, payment recording, renewal, restriction,
  restoration, and tenant isolation
- Restore testing, monitoring alerts, legal documents, and support procedures are approved
- Android/desktop artifacts are signed and tested on clean devices

The final customer-facing and owner-operating model is defined in `delivery-model.md`.
