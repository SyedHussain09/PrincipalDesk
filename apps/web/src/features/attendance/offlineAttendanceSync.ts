import type { SupabaseClient } from "@supabase/supabase-js";
import { syncQueuedAttendanceEvents } from "@nizamhq/data";

export type AttendanceSyncOutcome = {
  complete: boolean;
  synced: number;
  failed: number;
  attempts: number;
  error: Error | null;
};

type AttendanceSyncBatch = { synced: number; failed: number };
type SyncBatch = (client: SupabaseClient) => Promise<AttendanceSyncBatch>;
type ConnectionProbe = (client: SupabaseClient) => Promise<void>;
type Wait = (milliseconds: number) => Promise<void>;

type AttendanceSyncOptions = {
  maxAttempts?: number;
  retryDelaysMs?: readonly number[];
  syncBatch?: SyncBatch;
  probeConnection?: ConnectionProbe;
  wait?: Wait;
};

const defaultRetryDelaysMs = [500, 1_500] as const;
const defaultRetryRoundDelaysMs = [15_000, 60_000, 300_000] as const;

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error("offline_attendance_sync_failed");
}

async function probeAuthenticatedBackend(client: SupabaseClient): Promise<void> {
  const { error } = await client.auth.getUser();
  if (error) throw error;
}

type RetryControllerOptions = {
  retryDelaysMs?: readonly number[];
  setTimer?: (callback: () => void, delay: number) => number;
  clearTimer?: (timer: number) => void;
};

export function createBoundedAttendanceRetryController(
  retry: () => void | Promise<void>,
  options: RetryControllerOptions = {}
) {
  const retryDelaysMs = options.retryDelaysMs ?? defaultRetryRoundDelaysMs;
  const setTimer = options.setTimer ?? ((callback, delay) => window.setTimeout(callback, delay));
  const clearTimer = options.clearTimer ?? ((timer) => window.clearTimeout(timer));
  let nextRetry = 0;
  let timer: number | null = null;

  return {
    schedule(): boolean {
      if (timer !== null || nextRetry >= retryDelaysMs.length) return false;
      const delay = retryDelaysMs[nextRetry] ?? 0;
      nextRetry += 1;
      timer = setTimer(() => {
        timer = null;
        void Promise.resolve(retry()).catch(() => undefined);
      }, delay);
      return true;
    },
    reset(): void {
      if (timer !== null) clearTimer(timer);
      timer = null;
      nextRetry = 0;
    }
  };
}

export async function runAttendanceSyncWithRetry(
  client: SupabaseClient,
  options: AttendanceSyncOptions = {}
): Promise<AttendanceSyncOutcome> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const retryDelaysMs = options.retryDelaysMs ?? defaultRetryDelaysMs;
  const syncBatch = options.syncBatch ?? syncQueuedAttendanceEvents;
  const probeConnection = options.probeConnection ?? probeAuthenticatedBackend;
  const waitForRetry = options.wait ?? wait;
  let synced = 0;
  let failed = 0;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const result = await syncBatch(client);
      synced += result.synced;
      failed = result.failed;
      lastError = null;
      if (result.failed === 0) {
        // An empty queue does not prove that the backend is reachable. A successful
        // submission does, so probe only when no record contacted the backend.
        if (synced === 0) await probeConnection(client);
        return { complete: true, synced, failed: 0, attempts: attempt, error: null };
      }
    } catch (error) {
      lastError = normalizeError(error);
    }

    if (attempt < maxAttempts) {
      const delay = retryDelaysMs[Math.min(attempt - 1, retryDelaysMs.length - 1)] ?? 0;
      await waitForRetry(delay);
    }
  }

  return {
    complete: false,
    synced,
    failed,
    attempts: maxAttempts,
    error: lastError
  };
}

export function createAttendanceSyncCoordinator(options: AttendanceSyncOptions = {}) {
  let inFlight: Promise<AttendanceSyncOutcome> | null = null;

  return {
    request(client: SupabaseClient): Promise<AttendanceSyncOutcome> {
      if (inFlight) return inFlight;
      const pending = runAttendanceSyncWithRetry(client, options).finally(() => {
        if (inFlight === pending) inFlight = null;
      });
      inFlight = pending;
      return pending;
    }
  };
}

export const attendanceSyncCoordinator = createAttendanceSyncCoordinator();
