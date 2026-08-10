import type { SupabaseClient } from "@supabase/supabase-js";
import Dexie, { type EntityTable } from "dexie";
import {
  drainAttendanceEventQueue,
  retryableAttendanceQueueStates,
  type AttendanceQueueStore,
  type QueuedAttendanceEvent
} from "./offlineQueueCore";
import { submitAttendanceCapture } from "./repositories/operations";

export type { QueuedAttendanceEvent } from "./offlineQueueCore";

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
  return getDatabase()
    .attendanceEvents.where("state")
    .anyOf([...retryableAttendanceQueueStates])
    .count();
}

export async function syncQueuedAttendanceEvents(
  client: SupabaseClient
): Promise<{ synced: number; failed: number }> {
  const table = getDatabase().attendanceEvents;
  const store: AttendanceQueueStore = {
    async listByStates(states) {
      return table
        .where("state")
        .anyOf([...states])
        .sortBy("createdAt");
    },
    async update(id, changes) {
      await table.update(id, changes);
    },
    async delete(id) {
      await table.delete(id);
    }
  };

  return drainAttendanceEventQueue(store, async (event) => {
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
  });
}
