import { describe, expect, it, vi } from "vitest";
import {
  drainAttendanceEventQueue,
  retryableAttendanceQueueStates,
  type AttendanceQueueStore,
  type QueuedAttendanceEvent
} from "../../../../../packages/data/src/offlineQueueCore";

const interruptedEvent: QueuedAttendanceEvent = {
  id: 7,
  tenantId: "00000000-0000-4000-8000-000000000001",
  branchId: "00000000-0000-4000-8000-000000000002",
  staffId: "00000000-0000-4000-8000-000000000003",
  eventType: "check_in",
  occurredAt: "2026-08-10T08:00:00.000Z",
  idempotencyKey: "attendance-device-7",
  state: "syncing",
  attemptCount: 1,
  lastError: "interrupted",
  createdAt: "2026-08-10T08:00:00.000Z"
};

describe("offline attendance queue recovery", () => {
  it("includes an interrupted syncing record and safely resubmits it", async () => {
    const listByStates = vi.fn().mockResolvedValue([interruptedEvent]);
    const update = vi.fn().mockResolvedValue(undefined);
    const remove = vi.fn().mockResolvedValue(undefined);
    const store: AttendanceQueueStore = { listByStates, update, delete: remove };
    const submit = vi.fn().mockResolvedValue(undefined);

    await expect(drainAttendanceEventQueue(store, submit)).resolves.toEqual({
      synced: 1,
      failed: 0
    });

    expect(listByStates).toHaveBeenCalledWith(retryableAttendanceQueueStates);
    expect(retryableAttendanceQueueStates).toContain("syncing");
    expect(update).toHaveBeenNthCalledWith(1, interruptedEvent.id, {
      state: "syncing",
      attemptCount: 2,
      lastError: null
    });
    expect(submit).toHaveBeenCalledWith(interruptedEvent);
    expect(remove).toHaveBeenCalledWith(interruptedEvent.id);
  });

  it("returns a resubmission to the failed state for a later retry", async () => {
    const update = vi.fn().mockResolvedValue(undefined);
    const store: AttendanceQueueStore = {
      listByStates: vi.fn().mockResolvedValue([interruptedEvent]),
      update,
      delete: vi.fn().mockResolvedValue(undefined)
    };

    await expect(
      drainAttendanceEventQueue(store, vi.fn().mockRejectedValue(new Error("network_down")))
    ).resolves.toEqual({ synced: 0, failed: 1 });
    expect(update).toHaveBeenLastCalledWith(interruptedEvent.id, {
      state: "failed",
      lastError: "network_down"
    });
  });

  it("does not silently call a corrupt persisted record synchronized", async () => {
    const recordWithoutPrimaryKey = { ...interruptedEvent, id: undefined };
    const submit = vi.fn();
    const update = vi.fn();
    const remove = vi.fn();
    const store: AttendanceQueueStore = {
      listByStates: vi.fn().mockResolvedValue([recordWithoutPrimaryKey]),
      update,
      delete: remove
    };

    await expect(drainAttendanceEventQueue(store, submit)).resolves.toEqual({
      synced: 0,
      failed: 1
    });
    expect(submit).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
