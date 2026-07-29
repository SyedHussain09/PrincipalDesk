import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchMembershipBranches, pilotBranches, type BranchOption } from "@nizamhq/data";
import { useAuth } from "./AuthProvider";

type WorkspaceContextValue = {
  tenantId: string | null;
  tenantName: string | null;
  branchId: string | null;
  branches: BranchOption[];
  setBranchId: (branchId: string) => void;
  hasCapability: (capability: string) => boolean;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const noBranches: BranchOption[] = [];

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { context, pilotMode, supabase } = useAuth();
  const membership = context?.memberships[0] ?? null;
  const [remoteBranches, setRemoteBranches] = useState<BranchOption[]>(noBranches);
  const branches = pilotMode ? pilotBranches : remoteBranches;
  const [branchId, setBranchId] = useState<string | null>(null);

  useEffect(() => {
    if (pilotMode || !supabase || !membership) {
      setRemoteBranches(noBranches);
      return;
    }
    let active = true;
    void fetchMembershipBranches(supabase, membership.tenantId, membership.branchIds)
      .then((nextBranches) => {
        if (active) setRemoteBranches(nextBranches);
      })
      .catch(() => {
        if (active) setRemoteBranches(noBranches);
      });
    return () => {
      active = false;
    };
  }, [membership, pilotMode, supabase]);

  useEffect(() => {
    setBranchId(branches[0]?.id ?? membership?.branchIds[0] ?? null);
  }, [branches, membership?.branchIds]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      tenantId: membership?.tenantId ?? null,
      tenantName: membership?.tenantName ?? null,
      branchId,
      branches,
      setBranchId,
      hasCapability: (capability) => membership?.capabilities.includes(capability) ?? false
    }),
    [branchId, branches, membership]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used within WorkspaceProvider.");
  return value;
}
