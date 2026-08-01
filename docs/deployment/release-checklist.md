# PrincipalDesk production release checklist

Every item is a gate. Record evidence in a private release ledger and run
`pnpm validate:production -- --env-file <protected-release-env-file>` before approving paid customer
use.

## Ownership and identity

- [ ] Netlify, Supabase, monitoring, email, Google Play, and signing accounts are owned by the
      PrincipalDesk business owner, not a contractor
- [ ] Recovery methods and at least two MFA-protected administrators are documented
- [ ] Public support and security email addresses are active
- [ ] Privacy notice and terms are reviewed for the actual Pakistan-based business and approved

## Supabase production

- [ ] The production project exists in the approved region
- [ ] Local isolation/database tests and the controlled fictional-data verification pass
- [ ] Migrations and required Edge Functions are deployed from the recorded commit
- [ ] Site URL, redirect URLs, SMTP, invitation templates, and invite-only policy are verified
- [ ] First platform owner is created through a trusted server-side process and has verified TOTP MFA
- [ ] Tenant A/Tenant B RLS, RPC authorization, signed URLs, payroll calculations, and audit tests pass
- [ ] Automated backups/PITR and the separate Storage strategy are active
- [ ] Monthly isolated restore drill passes

## Netlify production

- [ ] The selected `*.netlify.app` production name and environment variables are correct
- [ ] Demo mode is false and production points only to production Supabase
- [ ] Deep links, security headers, immutable assets, service worker updates, install prompt, RTL, and
      360-pixel layout pass
- [ ] No public source maps or secret values are present in the bundle
- [ ] Monitoring records the deployment release and the outside-network uptime check passes

## Commercial operations

- [ ] Private monthly-first and yearly plans, module entitlements, and limits match the sales policy
- [ ] Organization creation, owner invitation, payment recording, renewal, restriction, restoration,
      and audit history pass
- [ ] WhatsApp `+92 326 1331555`, QR code, sales message, and support message are verified on a second
      real phone
- [ ] Onboarding, support access, renewal, suspension, export, and offboarding procedures are assigned

## Release artifacts

- [ ] Web/PWA build, automated tests, static Supabase security validation, and Tauri validation pass
- [ ] Clean-device Windows package is signed and tested
- [ ] Android upload key has encrypted backup; signed AAB and controlled-test APK pass clean-device
      testing
- [ ] Release notes, commit, migration, function versions, artifact hashes, and rollback target are
      recorded

## Approval

- [ ] Product owner approves release
- [ ] Security/operations owner approves release
- [ ] First customer is onboarded as a supervised production pilot before broad sales
