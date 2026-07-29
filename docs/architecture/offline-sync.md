# Offline synchronization

Dexie stores only queued attendance commands required to resume submission: tenant, branch, staff, event kind/time, installation-scoped idempotency key, local creation time, attempt count, state, and a redacted error code.

## Algorithm

1. Capture the original occurrence time and create the idempotency key once.
2. Store the command before showing “queued.”
3. When online/authenticated, process commands in creation order.
4. Mark one command `syncing`, submit with the same key, and accept duplicate success.
5. The server records receipt time independently and may mark late arrival pending verification.
6. Delete the local command only after authoritative acknowledgement.
7. Refetch derived attendance and display conflicts explicitly.

Retries never invent a new occurrence time or key. Sensitive payroll, contracts, documents, and policy payloads are not retained for offline use. Sign-out does not silently submit another user’s queue; the queue is scoped and must be reconciled by installation identity.
