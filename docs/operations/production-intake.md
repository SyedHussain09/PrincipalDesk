# PrincipalDesk production intake

This is the two-step owner-to-production handoff. Do not put passwords, API secret keys, private
signing keys, recovery codes, or customer personal data in this document or in chat.

## Step 1 - Owner information and accounts

### Business identity - confirmed

- Legal/public product name: PrincipalDesk
- Registered company: No
- Country: Pakistan
- Business address: Gujranwala, Pakistan
- Public website: `https://principaldesk.netlify.app`; no custom `.com` domain
- Private platform-owner email: xbotstartup@gmail.com
- Public support email: xbotstartup@gmail.com
- Security contact email: xbotstartup@gmail.com
- Sales and support WhatsApp: +92 326 1331555
- WhatsApp business display name: PrincipalDesk
- Support availability: 24/7
- Application timezone: Asia/Karachi
- D-U-N-S number: None
- Billing currency: PKR
- Initial Supabase tier: Free for staging, sales demos, and the supervised launch phase
- Confirmed Supabase organization: PrincipalDesk
- Production project name: principaldesk-production
- Preferred project region: South Asia (Mumbai), `ap-south-1`

Before release, confirm that the supplied WhatsApp number can receive a message from the generated
`wa.me` link. The app uses the number exactly as supplied.

### Commercial model - confirmed

- Primary subscription interval: Monthly
- Additional interval: Yearly
- Collection method: Manual, arranged through WhatsApp/call
- Public prices: No
- Public checkout/payment gateway: No
- Platform-owner payment control: Record reference, mark paid, renew access
- Plan limits and entitlements: Managed from the platform-owner workspace

PrincipalDesk records the contracted plan, start date, renewal date, payment reference, status,
and administrator notes. It does not automatically charge a card or bank account.

Launch commercial policy:

- Prices, any setup fee, and limits are quoted privately for each organization and recorded in its
  assigned platform plan; no global public price is required.
- Monthly is the default interval and yearly is available by private agreement.
- Access is activated only after an administrator verifies payment independently and records its
  reference. A screenshot alone is not payment verification.
- Renewal reminders, grace dates, restriction, restoration, cancellation, and refund terms are
  written in the customer's quote and then recorded in PrincipalDesk.
- Payment references use `PD-YYYYMM-####` unless an organization supplies its own reference.

### WhatsApp sales and support - confirmed

- Sales number: +92 326 1331555
- Support number: +92 326 1331555
- Public WhatsApp contact page: Yes
- Floating WhatsApp action: Yes
- WhatsApp QR code: Yes
- Sales, support, and renewal messages: Prefilled by PrincipalDesk
- Subscription/payment discussion: Private, outside public checkout

### Production accounts - connected

- Netlify serves the confirmed `principaldesk.netlify.app` production site.
- Supabase project `principaldesk-production` is connected in South Asia (Mumbai).
- Two separate PrincipalDesk platform-owner accounts use strong, unique passwords and verified recovery email.
- Brevo custom SMTP is connected for production authentication email.
- GitHub Actions runs CI, deployment verification, uptime monitoring, encrypted backup/restore
  verification, and signed native release workflows.
- The Android signing/upload key is protected outside the repository and supplied to release CI as
  encrypted secrets.
- Google Play and a native signed Windows installer are optional future sales channels. The launch
  channels are the PWA and signed direct-download Android APK.

Secrets are entered directly in the relevant provider dashboard or protected CI environment.

The owner has chosen one hosted production project on the initial Free tier. PrincipalDesk therefore
runs encrypted off-site database/Auth/Storage exports with an isolated restore and integrity check.
That launch backup gate is complete. Provider limits are monitored and the plan is upgraded before
usage exceeds the free allowance.

### Authentication and access policy - confirmed

- Customer accounts are invite-only and email addresses must be verified.
- All accounts use a simple work-email and password sign-in. Passwords must meet the production
  strength policy; access remains invite-only, role-scoped and tenant-isolated.
- Support access is disabled by default and requires a time-limited, capability-scoped, audited
  customer approval.
- Launch roles are Owner, Principal, HR, Payroll, Manager, and Staff.
- A user may hold explicit memberships in multiple organizations; every request remains tenant
  scoped.
- Account export or deletion starts through the published support contact and requires verified,
  recorded approval before execution.

### First production customer - provide only approved data

- Legal organization name and public display name
- Short tenant code/slug and organization logo
- Owner/principal full name, work email, and phone
- Subscription plan, start date, and renewal date
- Campus list with serial codes
- Departments, designations, staff import, shifts, attendance rules, and leave allowances
- Payroll rules and payslip/invoice branding

Initial dry runs use fictional or customer-approved test records before live payroll or attendance.

### Legal and operating rules - still required

- Final privacy policy, product terms, and data processing agreement
- Service-level/support agreement
- Data retention periods and backup recovery objectives
- Incident notification contact
- Customer export format and account/tenant deletion process

Have final commercial and privacy documents reviewed for every country where PrincipalDesk is sold.

## Step 2 - Production completion after accounts are connected

1. Platform-owner control for organizations, private plans, manual subscriptions, entitlements,
   renewals, restriction/suspension, support, health, and audit history.
2. Customer administration for organization identity, campuses, users, roles, staff import,
   policies, subscription visibility, exports, and support.
3. Invite-only Supabase authentication, verified identities, strong passwords, tenant-scoped roles, Row-Level
   Security, private storage, audit events, and safe support access.
4. A public WhatsApp contact page plus sales, support, onboarding, and renewal actions using
   configured prefilled messages and a QR code.
5. Manual commercial operations that record payment references without a payment gateway.
6. One production Supabase environment with controlled migrations, functions, storage, scheduled
   jobs, SMTP, off-site backups, restore testing, monitoring, and alerts.
7. A production Netlify `.netlify.app` site with protected environment values, HTTPS, security
   headers, deploy previews, rollback, and uptime monitoring.
8. Signed Android AAB/APK releases, Play Console testing/release configuration, and installable
   desktop packages with protected signing credentials.
9. Desktop/mobile validation, tenant-isolation tests, database tests, accessibility tests,
   offline/reconnect tests, security review, and release evidence.
10. Repeatable onboarding, renewal, suspension, support, backup, incident, and offboarding
    runbooks so PrincipalDesk can be sold repeatedly without rebuilding it for each customer.
