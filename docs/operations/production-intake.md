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

Still to decide before the first paid customer:

- Private monthly/yearly contracted amounts
- Whether a one-time setup fee applies
- Trial length, renewal reminder schedule, grace period, and post-expiry behavior
- Cancellation/refund rule and invoice/reference format
- Final campus/staff/storage limits for each private plan

### WhatsApp sales and support - confirmed

- Sales number: +92 326 1331555
- Support number: +92 326 1331555
- Public WhatsApp contact page: Yes
- Floating WhatsApp action: Yes
- WhatsApp QR code: Yes
- Sales, support, and renewal messages: Prefilled by PrincipalDesk
- Subscription/payment discussion: Private, outside public checkout

### Production accounts - owner action required

Confirm account ownership/access without sharing secret values in chat:

- Netlify account/team for the confirmed `principaldesk.netlify.app` site
- Supabase organization plus the production project
- Private email address for the first PrincipalDesk platform-owner account
- Selected Supabase region close to Pakistan/customer base
- Transactional email/SMTP provider when the support email is selected
- Error-monitoring and uptime-monitoring accounts
- Google Play Console account matching the real owner/business status
- Android signing/upload key stored outside the repository
- Windows code-signing certificate later if a trusted signed installer is required

Secrets are entered directly in the relevant provider dashboard or protected CI environment.

The owner has chosen one hosted production project. Free projects do not include automatic backups
and can pause after one week of inactivity. Until the production organization is upgraded,
PrincipalDesk must perform tested off-site database and Storage exports and must not mark the
automatic-backup release gate complete.

### Authentication and access policy - still to confirm

- Customer accounts are invite-only: Recommended Yes
- Require verified email: Recommended Yes
- Require MFA for platform owners, principals, and payroll roles: Recommended Yes
- Allowed support-session duration
- Any roles beyond Owner, Principal, HR, Payroll, Manager, and Staff
- Whether one user may belong to multiple organizations
- Account/data deletion contact and approval process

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
3. Invite-only Supabase authentication, verified identities, MFA, tenant-scoped roles, Row-Level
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
