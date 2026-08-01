import { useState, type SyntheticEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, ShieldCheck, ShieldPlus, Smartphone, Trash2 } from "lucide-react";
import { Button, StatusBadge } from "@nizamhq/ui";
import { useAuth } from "../../app/providers/AuthProvider";
import { ErrorState } from "../../components/ErrorState";
import { LoadingScreen } from "../../components/LoadingScreen";
import { requiresPrivilegedMfa } from "../../app/providers/authPolicy";

type Enrollment = {
  id: string;
  qrCode: string;
  secret: string;
};

export default function SecurityPage() {
  const { supabase, context, pilotMode } = useAuth();
  const queryClient = useQueryClient();
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const factorsQuery = useQuery({
    queryKey: ["mfa-factors", context?.userId],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) throw new Error("mfa_not_configured");
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw new Error("mfa_factors_failed");
      return data.totp;
    }
  });

  const enrollMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error("mfa_not_configured");
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "PrincipalDesk Authenticator"
      });
      if (error) throw new Error("mfa_enrollment_failed");
      return {
        id: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret
      };
    },
    onSuccess: (nextEnrollment) => {
      setEnrollment(nextEnrollment);
      setNotice(null);
    },
    onError: () => setNotice("Authenticator enrollment could not be started.")
  });

  const verifyMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !enrollment) throw new Error("mfa_enrollment_missing");
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollment.id,
        code
      });
      if (error) throw new Error("mfa_verification_failed");
    },
    onSuccess: async () => {
      setEnrollment(null);
      setCode("");
      setNotice("Authenticator protection is active.");
      await queryClient.invalidateQueries({ queryKey: ["mfa-factors"] });
    },
    onError: () => setNotice("The code was not accepted. Use the newest six-digit code.")
  });

  const unenrollMutation = useMutation({
    mutationFn: async (factorId: string) => {
      if (!supabase) throw new Error("mfa_not_configured");
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw new Error("mfa_unenroll_failed");
    },
    onSuccess: async () => {
      setNotice("Authenticator removed.");
      await queryClient.invalidateQueries({ queryKey: ["mfa-factors"] });
    },
    onError: () => setNotice("The authenticator could not be removed from this session.")
  });

  if (pilotMode) {
    return (
      <main className="workspace-main security-page">
        <header className="security-header">
          <span className="operations-title__icon">
            <ShieldCheck aria-hidden="true" size={24} />
          </span>
          <div>
            <span className="eyebrow">Account protection</span>
            <h1>Security and MFA</h1>
            <p>
              Authenticator enrollment becomes available after production Supabase is connected.
            </p>
          </div>
        </header>
        <section className="security-status-card">
          <div>
            <span className="icon-frame">
              <Smartphone aria-hidden="true" size={19} />
            </span>
            <div>
              <h2>Local pilot session</h2>
              <p>No real identity or privileged customer data is used in pilot mode.</p>
            </div>
          </div>
          <StatusBadge tone="neutral">Production setup required</StatusBadge>
        </section>
      </main>
    );
  }

  if (factorsQuery.isPending) return <LoadingScreen />;
  if (factorsQuery.isError) return <ErrorState onRetry={() => void factorsQuery.refetch()} />;

  const verifiedFactors = factorsQuery.data;
  const privileged = context ? requiresPrivilegedMfa(context) : false;
  const submitVerification = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    verifyMutation.mutate();
  };

  return (
    <main className="workspace-main security-page">
      <header className="security-header">
        <span className="operations-title__icon">
          <ShieldCheck aria-hidden="true" size={24} />
        </span>
        <div>
          <span className="eyebrow">Account protection</span>
          <h1>Security and MFA</h1>
          <p>Protect privileged attendance, payroll, people and platform-owner actions.</p>
        </div>
      </header>

      {notice ? (
        <p className="security-notice" role="status">
          {notice}
        </p>
      ) : null}

      <section className="security-status-card">
        <div>
          <span className="icon-frame">
            <Smartphone aria-hidden="true" size={19} />
          </span>
          <div>
            <h2>Authenticator app</h2>
            <p>Time-based one-time codes work offline and are required again on new sessions.</p>
          </div>
        </div>
        <StatusBadge tone={verifiedFactors.length > 0 ? "positive" : "warning"}>
          {verifiedFactors.length > 0 ? "Protected" : "Setup required"}
        </StatusBadge>
      </section>

      {privileged && verifiedFactors.length === 0 ? (
        <div className="security-warning">
          <ShieldPlus aria-hidden="true" size={19} />
          <p>
            This account has privileged access. Complete authenticator setup before production use.
          </p>
        </div>
      ) : null}

      {enrollment ? (
        <section className="security-enrollment-card">
          <div>
            <span className="eyebrow">Enrollment in progress</span>
            <h2>Scan and verify</h2>
            <p>Scan this QR code in your authenticator app, then enter its current code.</p>
          </div>
          <div className="security-enrollment-grid">
            <img alt="Authenticator enrollment QR code" src={enrollment.qrCode} />
            <div>
              <small>Manual setup key</small>
              <code>{enrollment.secret}</code>
              <form onSubmit={submitVerification}>
                <label>
                  Six-digit code
                  <input
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    maxLength={6}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    pattern="[0-9]{6}"
                    required
                    value={code}
                  />
                </label>
                <div>
                  <Button
                    onClick={() => {
                      setEnrollment(null);
                      setCode("");
                    }}
                    type="button"
                    variant="secondary"
                  >
                    Cancel
                  </Button>
                  <Button disabled={verifyMutation.isPending || code.length !== 6} type="submit">
                    Verify and activate
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </section>
      ) : null}

      <section className="security-factor-list">
        <div className="platform-section-heading">
          <div>
            <span className="eyebrow">Registered factors</span>
            <h2>Your authenticator devices</h2>
            <p>Remove only a device you no longer control or use.</p>
          </div>
          {!enrollment ? (
            <Button disabled={enrollMutation.isPending} onClick={() => enrollMutation.mutate()}>
              <KeyRound aria-hidden="true" size={17} />
              Add authenticator
            </Button>
          ) : null}
        </div>
        {verifiedFactors.length === 0 ? (
          <p className="security-empty">No verified authenticator is registered.</p>
        ) : (
          verifiedFactors.map((factor) => (
            <article key={factor.id}>
              <span className="icon-frame">
                <Smartphone aria-hidden="true" size={18} />
              </span>
              <div>
                <strong>{factor.friendly_name ?? "Authenticator app"}</strong>
                <small>Verified TOTP factor</small>
              </div>
              <Button
                disabled={
                  unenrollMutation.isPending || (privileged && verifiedFactors.length === 1)
                }
                onClick={() => unenrollMutation.mutate(factor.id)}
                size="compact"
                title={
                  privileged && verifiedFactors.length === 1
                    ? "Privileged accounts must retain one verified authenticator."
                    : undefined
                }
                variant="quiet"
              >
                <Trash2 aria-hidden="true" size={15} />
                Remove
              </Button>
            </article>
          ))
        )}
      </section>
    </main>
  );
}
