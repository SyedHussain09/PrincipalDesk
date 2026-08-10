import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createBoundedAttendanceRetryController,
  createAttendanceSyncCoordinator,
  runAttendanceSyncWithRetry
} from "./offlineAttendanceSync";

const client = {} as SupabaseClient;

describe("offline attendance synchronization", () => {
  it("retries failed events and reports completion only after the queue is clear", async () => {
    const syncBatch = vi
      .fn()
      .mockResolvedValueOnce({ synced: 2, failed: 1 })
      .mockResolvedValueOnce({ synced: 1, failed: 0 });
    const wait = vi.fn().mockResolvedValue(undefined);

    await expect(
      runAttendanceSyncWithRetry(client, { syncBatch, wait, retryDelaysMs: [25] })
    ).resolves.toEqual({
      complete: true,
      synced: 3,
      failed: 0,
      attempts: 2,
      error: null
    });
    expect(syncBatch).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledWith(25);
  });

  it("stops after the configured retry bound", async () => {
    const syncBatch = vi.fn().mockResolvedValue({ synced: 0, failed: 2 });
    const wait = vi.fn().mockResolvedValue(undefined);

    const outcome = await runAttendanceSyncWithRetry(client, {
      maxAttempts: 3,
      retryDelaysMs: [10, 20],
      syncBatch,
      wait
    });

    expect(outcome).toMatchObject({ complete: false, failed: 2, attempts: 3 });
    expect(syncBatch).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenNthCalledWith(1, 10);
    expect(wait).toHaveBeenNthCalledWith(2, 20);
  });

  it("probes the authenticated backend before an empty queue is called online", async () => {
    const syncBatch = vi.fn().mockResolvedValue({ synced: 0, failed: 0 });
    const probeConnection = vi
      .fn()
      .mockRejectedValueOnce(new Error("backend_unreachable"))
      .mockResolvedValueOnce(undefined);
    const wait = vi.fn().mockResolvedValue(undefined);

    await expect(
      runAttendanceSyncWithRetry(client, {
        maxAttempts: 2,
        retryDelaysMs: [10],
        syncBatch,
        probeConnection,
        wait
      })
    ).resolves.toEqual({
      complete: true,
      synced: 0,
      failed: 0,
      attempts: 2,
      error: null
    });
    expect(syncBatch).toHaveBeenCalledTimes(2);
    expect(probeConnection).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledWith(10);
  });

  it("keeps an empty queue in error when authenticated reachability cannot be confirmed", async () => {
    const outcome = await runAttendanceSyncWithRetry(client, {
      maxAttempts: 1,
      syncBatch: vi.fn().mockResolvedValue({ synced: 0, failed: 0 }),
      probeConnection: vi.fn().mockRejectedValue(new Error("backend_unreachable"))
    });

    expect(outcome).toMatchObject({
      complete: false,
      synced: 0,
      failed: 0,
      attempts: 1,
      error: new Error("backend_unreachable")
    });
  });

  it("coalesces concurrent requests into one queue drain", async () => {
    let resolveBatch: ((value: { synced: number; failed: number }) => void) | undefined;
    const syncBatch = vi.fn(
      () =>
        new Promise<{ synced: number; failed: number }>((resolve) => {
          resolveBatch = resolve;
        })
    );
    const coordinator = createAttendanceSyncCoordinator({ syncBatch });

    const first = coordinator.request(client);
    const second = coordinator.request(client);
    expect(first).toBe(second);
    expect(syncBatch).toHaveBeenCalledTimes(1);

    resolveBatch?.({ synced: 1, failed: 0 });
    await expect(first).resolves.toMatchObject({ complete: true, synced: 1 });
  });

  it("schedules only bounded retry rounds and resets after an external trigger", async () => {
    const timers = new Map<number, () => void>();
    let nextTimer = 0;
    const retry = vi.fn();
    const controller = createBoundedAttendanceRetryController(retry, {
      retryDelaysMs: [10, 20],
      setTimer: (callback) => {
        nextTimer += 1;
        timers.set(nextTimer, callback);
        return nextTimer;
      },
      clearTimer: (timer) => timers.delete(timer)
    });

    expect(controller.schedule()).toBe(true);
    expect(controller.schedule()).toBe(false);
    timers.get(1)?.();
    await Promise.resolve();
    expect(retry).toHaveBeenCalledTimes(1);

    expect(controller.schedule()).toBe(true);
    timers.get(2)?.();
    await Promise.resolve();
    expect(retry).toHaveBeenCalledTimes(2);
    expect(controller.schedule()).toBe(false);

    controller.reset();
    expect(controller.schedule()).toBe(true);
    timers.get(3)?.();
    await Promise.resolve();
    expect(retry).toHaveBeenCalledTimes(3);
  });
});
