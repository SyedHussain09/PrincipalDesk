import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../app/providers/AuthProvider";
import {
  attendanceSyncCoordinator,
  createBoundedAttendanceRetryController
} from "./offlineAttendanceSync";

export type AppConnectionState = "pilot" | "online" | "syncing" | "offline" | "sync-error";

function initialConnectionState(pilotMode: boolean): AppConnectionState {
  if (pilotMode) return "pilot";
  return navigator.onLine ? "syncing" : "offline";
}

function isBrowserOnline(): boolean {
  return window.navigator.onLine;
}

export function useOfflineAttendanceSync(): AppConnectionState {
  const { pilotMode, supabase } = useAuth();
  const queryClient = useQueryClient();
  const mounted = useRef(false);
  const synchronizeRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const retryController = useRef<ReturnType<typeof createBoundedAttendanceRetryController> | null>(
    null
  );
  const [connectionState, setConnectionState] = useState<AppConnectionState>(() =>
    initialConnectionState(pilotMode)
  );

  const synchronize = useCallback(async () => {
    if (pilotMode) {
      retryController.current?.reset();
      if (mounted.current) setConnectionState("pilot");
      return;
    }
    if (!supabase || !isBrowserOnline()) {
      retryController.current?.reset();
      if (mounted.current) setConnectionState("offline");
      return;
    }

    if (mounted.current) setConnectionState("syncing");
    const outcome = await attendanceSyncCoordinator.request(supabase).catch(() => null);
    if (!mounted.current) return;
    if (!isBrowserOnline()) {
      retryController.current?.reset();
      setConnectionState("offline");
      return;
    }
    if (!outcome?.complete) {
      setConnectionState("sync-error");
      retryController.current?.schedule();
      return;
    }

    if (outcome.synced > 0) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["operations"] }),
        queryClient.invalidateQueries({ queryKey: ["today-workspace"] }),
        queryClient.invalidateQueries({ queryKey: ["workspace-setup"] })
      ]);
      if (!isBrowserOnline()) {
        retryController.current?.reset();
        setConnectionState("offline");
        return;
      }
    }
    retryController.current?.reset();
    setConnectionState("online");
  }, [pilotMode, queryClient, supabase]);

  useEffect(() => {
    synchronizeRef.current = synchronize;
  }, [synchronize]);

  useEffect(() => {
    mounted.current = true;
    const controller = createBoundedAttendanceRetryController(() => synchronizeRef.current());
    retryController.current = controller;
    const retryNow = () => {
      controller.reset();
      void synchronizeRef.current();
    };
    const handleOnline = () => retryNow();
    const handleFocus = () => retryNow();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") retryNow();
    };
    const handleOffline = () => {
      controller.reset();
      setConnectionState("offline");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      mounted.current = false;
      controller.reset();
      if (retryController.current === controller) retryController.current = null;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    retryController.current?.reset();
    void synchronizeRef.current();
  }, [pilotMode, supabase]);

  return connectionState;
}
