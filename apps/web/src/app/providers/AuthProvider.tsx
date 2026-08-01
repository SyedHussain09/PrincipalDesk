import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fetchAuthenticatedContext,
  getSupabaseClient,
  hasSupabaseConfig,
  pilotContext,
  type AuthenticatedContext
} from "@nizamhq/data";
import { runtimeConfig } from "../runtimeConfig";
import { requiresPrivilegedMfa } from "./authPolicy";

type AuthState =
  | "loading"
  | "authenticated"
  | "mfa_enrollment_required"
  | "mfa_required"
  | "anonymous";

type AuthContextValue = {
  state: AuthState;
  context: AuthenticatedContext | null;
  supabase: SupabaseClient | null;
  pilotMode: boolean;
  pilotAvailable: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  verifyMfa: (code: string) => Promise<void>;
  refreshAuth: () => Promise<void>;
  enterPilot: () => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const PILOT_SESSION_KEY = "nizamhq:guided-pilot";

const supabaseConfig = {
  url: runtimeConfig.supabase.url,
  anonKey: runtimeConfig.supabase.anonKey
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const pilotAvailable = import.meta.env.DEV || runtimeConfig.demoMode;
  const persistedPilot =
    pilotAvailable && window.sessionStorage.getItem(PILOT_SESSION_KEY) === "active";
  const [state, setState] = useState<AuthState>(persistedPilot ? "authenticated" : "loading");
  const [context, setContext] = useState<AuthenticatedContext | null>(
    persistedPilot ? pilotContext : null
  );
  const [pilotMode, setPilotMode] = useState(persistedPilot);
  const supabase = useMemo(
    () => (hasSupabaseConfig(supabaseConfig) ? getSupabaseClient(supabaseConfig) : null),
    []
  );

  const refreshContext = useCallback(async () => {
    if (pilotMode) {
      setContext(pilotContext);
      setState("authenticated");
      return;
    }
    if (!supabase) {
      setState("anonymous");
      return;
    }
    const nextContext = await fetchAuthenticatedContext(supabase);
    if (!nextContext) {
      setContext(null);
      setState("anonymous");
      return;
    }

    const [{ data: assurance, error: assuranceError }, { data: factors, error: factorsError }] =
      await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors()
      ]);
    if (assuranceError || factorsError) {
      setContext(null);
      setState("anonymous");
      return;
    }

    setContext(nextContext);
    if (requiresPrivilegedMfa(nextContext) && factors.totp.length === 0) {
      setState("mfa_enrollment_required");
      return;
    }
    if (assurance.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
      setState("mfa_required");
      return;
    }
    setState("authenticated");
  }, [pilotMode, supabase]);

  useEffect(() => {
    void refreshContext();
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => void refreshContext(), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [refreshContext, supabase]);

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      context,
      supabase,
      pilotMode,
      pilotAvailable,
      signIn: async (email, password) => {
        if (!supabase) throw new Error("authentication_not_configured");
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error("invalid_credentials");
        await refreshContext();
      },
      requestPasswordReset: async (email) => {
        if (!supabase) throw new Error("authentication_not_configured");
        const redirectTo = `${window.location.origin}/forgot-password?mode=update`;
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw new Error("password_reset_failed");
      },
      updatePassword: async (password) => {
        if (!supabase) throw new Error("authentication_not_configured");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw new Error(error.code ?? "password_update_failed");
        await refreshContext();
      },
      verifyMfa: async (code) => {
        if (!supabase) throw new Error("authentication_not_configured");
        const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
        if (factorsError) throw new Error("mfa_factors_unavailable");
        const factor = factors.totp[0];
        if (!factor) throw new Error("verified_totp_factor_required");
        const { error } = await supabase.auth.mfa.challengeAndVerify({
          factorId: factor.id,
          code
        });
        if (error) throw new Error("mfa_verification_failed");
        await refreshContext();
      },
      refreshAuth: refreshContext,
      enterPilot: () => {
        if (!pilotAvailable) return;
        window.sessionStorage.setItem(PILOT_SESSION_KEY, "active");
        setPilotMode(true);
        setContext(pilotContext);
        setState("authenticated");
      },
      signOut: async () => {
        window.sessionStorage.removeItem(PILOT_SESSION_KEY);
        setPilotMode(false);
        setContext(null);
        if (supabase) await supabase.auth.signOut();
        setState("anonymous");
      }
    }),
    [context, pilotAvailable, pilotMode, refreshContext, state, supabase]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used within AuthProvider.");
  return value;
}
