# PrincipalDesk sellable delivery model

PrincipalDesk is built once and sold repeatedly. The production model has no customer-specific code
copies and no customer-specific APKs.

## What customers receive

- One official Netlify address: `https://principaldesk.netlify.app`
- One installable web/PWA experience for mobile and desktop
- One signed Android APK with application ID `pk.principaldesk.app`
- One invite-only login connected to the customer's isolated organization
- The modules, limits, campuses, policies, and subscription state assigned by the PrincipalDesk
  platform owner
- WhatsApp sales, onboarding, renewal, payment, and support through `+92 326 1331555`

## What PrincipalDesk controls

- Organization creation and owner invitation
- Private monthly-first and yearly plans
- Module entitlements and staff/campus/storage limits
- Manual payment references, renewal dates, grace, restriction, and restoration
- Release version, APK signing certificate, download checksum, and mandatory update status
- Monitoring, backups, incidents, support access, audit, export, and offboarding

## Updates

Web releases are atomic Netlify deployments. Installed PWAs receive the new application through the
service worker. A rollback restores the previous web bundle without reversing database migrations.

APK releases use an increasing Android version code and the same production signing certificate for
the entire lifetime of `pk.principaldesk.app`. The signed APK is uploaded under an immutable,
versioned object name. The Netlify `/install` page publishes its version, size, and SHA-256 checksum.
Older clients fetch the release manifest and display an update notice. Android asks the user to
approve direct APK installation; the operating system rejects an update signed by a different key.

## Environment separation

- Local development and automated tests use fictional data only.
- Production uses the public PrincipalDesk Netlify subdomain and one production Supabase project.
- Before customer activation, one controlled fictional organization verifies the live connection
  and is removed or archived after evidence is recorded.
- Customer data never moves from production into a local environment.

The initial production project uses the confirmed Free tier with tested off-site exports. Upgrade
when provider-managed backups and non-pausing service are required.

## First sale

The first paying customer is a supervised production pilot. PrincipalDesk completes onboarding,
tenant-isolation verification, owner sign-in, payment recording, backup evidence, and acceptance before
broader sales. Later customers use the same repeatable lifecycle without rebuilding the product.
