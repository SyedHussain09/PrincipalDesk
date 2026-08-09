import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchTodayWorkspace } from "@nizamhq/data";
import { useAuth } from "../../app/providers/AuthProvider";
import { useWorkspace } from "../../app/providers/WorkspaceProvider";
import { getCoherentPilotTodayWorkspace } from "../people/pilotPeople";

export type ConnectionState = "live" | "syncing" | "offline" | "pilot";

function getKarachiDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

export function useTodayWorkspace() {
  const { pilotMode, supabase } = useAuth();
  const { tenantId, branchId } = useWorkspace();
  const queryClient = useQueryClient();
  const [networkConnectionState, setNetworkConnectionState] = useState<
    Exclude<ConnectionState, "pilot">
  >(navigator.onLine ? "syncing" : "offline");
  const localDate = getKarachiDate();
  const queryKey = useMemo(
    () => ["today-workspace", tenantId, branchId, localDate],
    [branchId, localDate, tenantId]
  );

  const query = useQuery({
    queryKey,
    enabled: pilotMode || Boolean(supabase && tenantId && branchId),
    queryFn: async () => {
      if (pilotMode) {
        if (!branchId) throw new Error("workspace_not_ready");
        return getCoherentPilotTodayWorkspace(branchId);
      }
      if (!supabase || !tenantId || !branchId) throw new Error("workspace_not_ready");
      return fetchTodayWorkspace(supabase, tenantId, branchId, localDate);
    }
  });

  useEffect(() => {
    if (pilotMode) return;
    const goOffline = () => setNetworkConnectionState("offline");
    const goOnline = () => setNetworkConnectionState("syncing");
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);

    if (!supabase || !tenantId || !branchId) {
      return () => {
        window.removeEventListener("offline", goOffline);
        window.removeEventListener("online", goOnline);
      };
    }

    const channel = supabase
      .channel(`today_summary:${tenantId}:${branchId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance_days",
          filter: `branch_id=eq.${branchId}`
        },
        () => void queryClient.invalidateQueries({ queryKey })
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance_exceptions",
          filter: `branch_id=eq.${branchId}`
        },
        () => void queryClient.invalidateQueries({ queryKey })
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "staff",
          filter: `tenant_id=eq.${tenantId}`
        },
        () => void queryClient.invalidateQueries({ queryKey })
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "staff_shift_assignments",
          filter: `tenant_id=eq.${tenantId}`
        },
        () => void queryClient.invalidateQueries({ queryKey })
      )
      .subscribe((status) => {
        setNetworkConnectionState(
          ["SUBSCRIBED"].includes(status) ? "live" : navigator.onLine ? "syncing" : "offline"
        );
      });

    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
      void supabase.removeChannel(channel);
    };
  }, [branchId, pilotMode, queryClient, queryKey, supabase, tenantId]);

  const connectionState: ConnectionState = pilotMode ? "pilot" : networkConnectionState;
  return { ...query, connectionState };
}
