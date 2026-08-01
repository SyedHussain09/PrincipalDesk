# Privacy and data handling

PrincipalDesk follows data minimization. Required staff operations use a fictional/internal staff code, name, work contact, employment/attendance/leave/payroll evidence, and private documents selected by the tenant. National identifiers and payment references, if enabled, must be encrypted with managed keys and masked in the UI.

The default seed has no real national identifiers, telephone numbers, bank accounts, or live email domains. Logs use request IDs, entity IDs, status, and redacted error codes; they exclude passwords, tokens, document URLs, salary payloads, leave text, and biometric data.

Retention is tenant-configurable subject to law and contractual policy. Deletion of evidence-heavy records normally means archive plus retention expiry; audit and locked payroll are not silently edited. Exports expire and are stored privately. Data-subject requests require verified identity, tenant authorization, and an audit trail.

Backups are encrypted and access logged. Production data is never copied into local test
environments. Support access is time-bound and purpose-limited. A tenant remains responsible for
staff notice, lawful basis, local employment rules, and configuring the minimum necessary retention.
