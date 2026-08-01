# Support access

Platform support does not imply tenant data access.

1. Platform operator requests a tenant-scoped session with a specific reason and minimal capability
   list.
2. Tenant owner reviews and approves/rejects.
3. Approved session receives start/expiry no longer than eight hours.
4. Every read/write is attributed to the support identity and session.
5. The tenant or platform may revoke immediately; cron expires overdue sessions.
6. Support records the resolution without copying sensitive tenant data into external tickets.

Prohibited actions include requesting passwords, using service-role credentials interactively,
exporting payroll "for troubleshooting," extending expiry without a new approval, or changing the
capability allowlist after approval. Emergency access, if contractually provided, needs a
separately reviewed break-glass policy and post-incident notice.
