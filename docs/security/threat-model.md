# Threat model

## Protected assets

Tenant membership, staff identity/contact data, contracts, salary components, payment references, attendance evidence, leave reasons/evidence, payroll calculations/payslips, audit history, private exports, signing keys, and integration credentials.

Biometric templates are never PrincipalDesk assets because the product must not collect or store them.

## Trust boundaries and threats

- **Browser/webview to Supabase:** stolen JWT, XSS, insecure local cache, forged tenant ID. Mitigations: short sessions, CSP, input validation, RLS, capability functions, narrow offline queue, no service key.
- **Tenant to tenant:** ID guessing, joins/views, Realtime, signed URLs, Edge Functions, exports. Mitigations: `tenant_id` everywhere, security-invoker views, RLS, path-prefixed private buckets, server authorization, adversarial tests.
- **Staff to management:** route manipulation or direct queries. Mitigations: self-only RLS predicates based on the authenticated profile/staff mapping.
- **Support operator to tenant:** permanent privileged access. Mitigations: tenant approval, reason, capability allowlist, maximum eight-hour expiry, revocation, audit.
- **Device bridge:** stolen credential, replay, malicious CSV, secret logs. Mitigations: per-connection revocable token, hash comparison, idempotency, Pydantic validation, bounded file types/fields, redacted structured logs, OS keyring.
- **Payroll insider:** silent deduction or edit after lock. Mitigations: proposal/decision ledger, separate capabilities, state machine, source snapshots, immutable lock guard, reversal.
- **Supply chain/CI:** compromised dependency or secret. Mitigations: pinned locks, audit, Dependabot, secret scan, least-privilege deployment identities, protected environments, signed artifacts.

## Residual risks

Compromised authorized endpoints can view data within their role; device staff mapping can be wrong; organization-managed endpoints can capture screenshots; provider outages delay authoritative operations. Operational controls, monitoring, staff review, device mapping verification, and incident response reduce but do not eliminate these risks.
