# PrincipalDesk production launch record

Status: **APPROVED FOR CONTROLLED PAID ONBOARDING**

Approved scope: web, installable desktop/mobile PWA, and signed direct-download Android APK

Production URL: `https://principaldesk.netlify.app`

Production commit: `557984c7db780cf6e398078e2accc8df3669f043`

Recorded: 2026-08-03

This is the production record for the current release, not a list of unfinished work. A first
customer is onboarded as a supervised paid customer so that organization settings and acceptance
can be checked before live attendance or payroll data is entered.

## Ownership and access

- [x] Netlify, Supabase, GitHub, Brevo, monitoring, release, and signing access are held in the
      PrincipalDesk production accounts
- [x] Two separate PrincipalDesk platform administrators have strong passwords and verified recovery email
- [x] Public support and security contact is `xbotstartup@gmail.com`
- [x] WhatsApp sales and support uses `+92 326 1331555`
- [x] Privacy notice and terms are published for the Pakistan-based launch

## Supabase production

- [x] Production project `principaldesk-production` is healthy in South Asia (Mumbai)
- [x] Migrations and required Edge Functions are deployed from the recorded commit
- [x] Site URL, redirect URLs, custom SMTP, invite-only policy, and password recovery paths are configured
- [x] Platform-owner access is protected by identity verification, strong passwords, role checks and tenant isolation
- [x] Tenant isolation, RPC authorization, private Storage, payroll, and audit tests pass
- [x] Encrypted off-site database/Auth/Storage backup is active
- [x] The latest isolated restore and integrity verification passed for all production datasets

## Netlify and live application

- [x] `principaldesk.netlify.app` serves the production build and production Supabase only
- [x] Public pages, login, protected application routes, manifest, service worker, and release
      manifest return successfully
- [x] HTTPS, CSP, HSTS, frame protection, immutable assets, and SPA deep links are active
- [x] Desktop/mobile responsive, accessibility, RTL, offline/reconnect, and install flows pass
- [x] Public bundles contain no source maps or secret service credentials
- [x] Deployment and outside-network uptime monitoring pass on the recorded commit

## Commercial operations

- [x] Monthly-first and yearly private plans are supported without publishing prices
- [x] Organizations, plan limits, module entitlements, subscriptions, manual payment references,
      renewals, grace/restriction, and restoration are controlled from the platform workspace
- [x] Owner invitation, onboarding, tenant administration, support sessions, exports, audit, and
      offboarding have repeatable runbooks
- [x] WhatsApp link, QR code, sales message, and support message use the confirmed number
- [x] No payment gateway is required; payment is agreed externally and recorded by an administrator

## Release artifacts and evidence

- [x] CI, production build, automated tests, Supabase security validation, and Tauri validation pass
- [x] Signed Android APK/AAB release `1.0.0` passed Android 15 emulator installation and launch
- [x] The public APK is 19,447,518 bytes and matches the published SHA-256 checksum
- [x] The Android signing key is supplied to CI through protected secrets and is not in the repo
- [x] Production backup `principaldesk-production-backup-30761991312-1` completed an isolated restore
- [x] Release notes, commit, migration/function versions, artifact hashes, and rollback path are
      recorded by GitHub Actions and the immutable Android manifest

## Final approval

- [x] Product owner explicitly requested and approved launch completion
- [x] Technical security and operations gates pass on the exact production commit
- [x] PrincipalDesk may accept its first controlled paid customer now

## Optional future sales channels

These are not required for the approved launch scope and do not block sales:

- Google Play distribution. The signed direct-download Android APK is the current supported Android
  channel.
- Native Windows installer distribution. The installable PWA is the current supported desktop
  channel; a native Windows package should be offered only after obtaining a commercial Windows
  code-signing certificate.
- A custom domain. The confirmed Netlify subdomain is the supported production address.
