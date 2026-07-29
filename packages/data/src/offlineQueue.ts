import type { SupabaseClient } from "@supabase/supabase-js";
import Dexie, { type EntityTable } from "dexie";
import { submitAttendanceCapture } from "./repositories/operations";

export type QueuedAttendanceEvent = {
  id?: number;
  tenantId: string;
  branchId: string;
  staffId: string;
  eventType: "check_in" | "check_out";
  occurredAt: string;
  idempotencyKey: string;
  state: "queued" | "syncing" | "failed";
  attemptCount: number;
  lastError: string | null;
  createdAt: string;
};

class NizamOfflineDatabase extends Dexie {
  attendanceEvents!: EntityTable<QueuedAttendanceEvent, "id">;

  constructor() {
    super("nizamhq-offline-v1");
    this.version(1).stores({
      attendanceEvents: "++id, idempotencyKey, state, createdAt, [tenantId+branchId]"
    });
  }
}

let database: NizamOfflineDatabase | null = null;

function getDatabase(): NizamOfflineDatabase {
  if (typeof indexedDB === "undefined") throw new Error("offline_storage_unavailable");
  database ??= new NizamOfflineDatabase();
  return database;
}

export async function queueAttendanceEvent(
  input: Omit<QueuedAttendanceEvent, "id" | "state" | "attemptCount" | "lastError" | "createdAt">
): Promise<number> {
  const id = await getDatabase().attendanceEvents.add({
    ...input,
    state: "queued",
    attemptCount: 0,
    lastError: null,
    createdAt: new Date().toISOString()
  });
  if (id === undefined) throw new Error("offline_queue_key_missing");
  return id;
}

export async function countQueuedAttendanceEvents(): Promise<number> {
  return getDatabase().attendanceEvents.where("state").anyOf(["queued", "failed"]).count();
}

export async function syncQueuedAttendanceEvents(
  client: SupabaseClient
): Promise<{ synced: number; failed: number }> {
  const queue = await getDatabase()
    .attendanceEvents.where("state")
    .anyOf(["queued", "failed"])
    .sortBy("createdAt");
  let synced = 0;
  let failed = 0;
  for (const event of queue) {
    if (event.id === undefined) continue;
    await getDatabase().attendanceEvents.update(event.id, {
      state: "syncing",
      attemptCount: event.attemptCount + 1
    });
    try {
      await submitAttendanceCapture(client, {
        tenantId: event.tenantId,
        branchId: event.branchId,
        staffId: event.staffId,
        eventType: event.eventType,
        occurredAt: event.occurredAt,
        idempotencyKey: event.idempotencyKey,
        source: "offline_sync",
        offlineCreatedAt: event.createdAt
      });
      await getDatabase().attendanceEvents.delete(event.id);
      synced += 1;
    } catch (error) {
      await getDatabase().attendanceEvents.update(event.id, {
        state: "failed",
        lastError: error instanceof Error ? error.message : "offline_sync_failed"
      });
      failed += 1;
    }
  }
  return { synced, failed };
}
