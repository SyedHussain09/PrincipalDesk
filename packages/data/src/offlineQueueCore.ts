export type AttendanceQueueState = "queued" | "syncing" | "failed";

export type QueuedAttendanceEvent = {
  id?: number;
  tenantId: string;
  branchId: string;
  staffId: string;
  eventType: "check_in" | "check_out";
  occurredAt: string;
  idempotencyKey: string;
  state: AttendanceQueueState;
  attemptCount: number;
  lastError: string | null;
  createdAt: string;
};

export const retryableAttendanceQueueStates = [
  "queued",
  "syncing",
  "failed"
] as const satisfies readonly AttendanceQueueState[];

type AttendanceQueueUpdate = Partial<
  Pick<QueuedAttendanceEvent, "state" | "attemptCount" | "lastError">
>;

export type AttendanceQueueStore = {
  listByStates(states: readonly AttendanceQueueState[]): Promise<QueuedAttendanceEvent[]>;
  update(id: number, changes: AttendanceQueueUpdate): Promise<void>;
  delete(id: number): Promise<void>;
};

type SubmitQueuedAttendanceEvent = (event: QueuedAttendanceEvent) => Promise<void>;

export async function drainAttendanceEventQueue(
  store: AttendanceQueueStore,
  submit: SubmitQueuedAttendanceEvent
): Promise<{ synced: number; failed: number }> {
  const queue = await store.listByStates(retryableAttendanceQueueStates);
  let synced = 0;
  let failed = 0;

  for (const event of queue) {
    // A persisted record must have its IndexedDB primary key. Never report the
    // queue as clear if a corrupt/legacy record is missing it: surfacing a
    // failed item keeps the UI honest and avoids silent attendance loss.
    if (event.id === undefined) {
      failed += 1;
      continue;
    }
    await store.update(event.id, {
      state: "syncing",
      attemptCount: event.attemptCount + 1,
      lastError: null
    });

    try {
      await submit(event);
      await store.delete(event.id);
      synced += 1;
    } catch (error) {
      await store.update(event.id, {
        state: "failed",
        lastError: error instanceof Error ? error.message : "offline_sync_failed"
      });
      failed += 1;
    }
  }

  return { synced, failed };
}
