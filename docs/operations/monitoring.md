# Production monitoring

Monitoring is not complete until a real provider is connected and a test alert reaches the named
owner. Use the production environment and tag every event with its release version.

## Required signals

- Browser application failures from the global recovery boundary, tagged with release and
  environment
- Netlify site and `/login` availability from outside the provider network
- Supabase database health, connection pressure, storage, failed authentication, Edge Function
  errors, and scheduled-job failures
- Invitation, password-reset, notification, attendance-ingest, export, and subscription-operation
  failures
- Backup success and restore-drill due date
- Suspicious platform-admin actions and repeated sign-in or password-recovery failures

## Built-in uptime monitor

`.github/workflows/production-uptime.yml` probes the live Netlify home page, `/login`, and the
Supabase Auth health endpoint every five minutes from GitHub's external runner network. It retries
transient network failures, opens or updates a private `[Production] Uptime probe failed` issue, and
comments on and closes the incident after recovery. The manual `simulate_failure` input is the safe
alert-route test and does not affect production services or customer data.

## Privacy and alerting rules

Do not send passwords, tokens, OTPs, service-role keys, document contents, payroll values, or full
staff/customer records to monitoring. Use release IDs, tenant IDs only where justified, safe error
codes, and the application error reference. Limit dashboard access to named owner accounts.

Create SEV-1 and SEV-2 alert routes to at least two owner-controlled destinations. Configure
deduplication and an escalation if the first alert is not acknowledged. Uptime checks should run at
five-minute intervals or faster.

## Release verification

1. Deploy staging with the monitoring project configured.
2. Trigger a controlled frontend test error and confirm the release/environment tags.
3. Trigger the uptime test notification.
4. Confirm database/function/cron alert routes without exposing customer data.
5. Record screenshots or provider event IDs in the private release ledger.
6. Repeat the test in production without creating customer records.

Set `PRODUCTION_MONITORING_CONFIRMED=true` only after the production test alert is received.
