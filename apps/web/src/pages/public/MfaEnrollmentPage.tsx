import { useState, type SyntheticEvent } from "react";
import { ArrowRight, KeyRound, LogOut, ShieldCheck, Smartphone } from "lucide-react";
import { Navigate, useLocation } from "react-router";
import { Button } from "@nizamhq/ui";
import { productConfig } from "@nizamhq/config";
import { useAuth } from "../../app/providers/AuthProvider";
import { BrandMark } from "../../components/BrandMark";
import { LoadingScreen } from "../../components/LoadingScreen";

type Enrollment = {
  id: string;
  qrCode: string;
  secret: string;
};

export function MfaEnrollmentPage() {
  const { state, supabase, refreshAuth, signOut } = useAuth();
  const location = useLocation();
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locationState: unknown = location.state;
  const destination =
    typeof locationState === "object" &&
    locationState !== null &&
    "from" in locationState &&
    typeof locationState.from === "string"
      ? locationState.from
      : "/app/today";

  if (state === "loading") return <LoadingScreen />;
  if (state === "anonymous") return <Navigate replace to="/login" />;
  if (state === "mfa_required") return <Navigate replace to="/mfa" state={{ from: destination }} />;
  if (state === "authenticated") return <Navigate replace to={destination} />;

  const beginEnrollment = async () => {
    if (!supabase) return;
    setSubmitting(true);
    setError(null);
    try {
      const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) throw new Error("mfa_factors_unavailable");
      await Promise.all(
        factors.all
          .filter((factor) => factor.status === "unverified")
          .map((factor) => supabase.auth.mfa.unenroll({ factorId: factor.id }))
      );
      const { data, error: enrollmentError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "PrincipalDesk Authenticator"
      });
      if (enrollmentError) throw new Error("mfa_enrollment_failed");
      setEnrollment({ id: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
    } catch {
      setError("Authenticator setup could not start. Refresh this page and try once more.");
    } finally {
      setSubmitting(false);
    }
  };

  const cancelEnrollment = async () => {
    if (!supabase || !enrollment) return;
    setSubmitting(true);
    await supabase.auth.mfa.unenroll({ factorId: enrollment.id });
    setEnrollment(null);
    setCode("");
    setSubmitting(false);
  };

  const verifyEnrollment = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !enrollment) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: verificationError } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollment.id,
        code
      });
      if (verificationError) throw new Error("mfa_verification_failed");
      await refreshAuth();
    } catch {
      setError("That code was not accepted. Wait for the newest six-digit code and try again.");
      setCode("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page mfa-enrollment-page">
      <section className="auth-panel">
        <div className="public-brand">
          <BrandMark />
          <strong>{productConfig.name}</strong>
        </div>
        <div className="auth-copy">
          <span className="eyebrow">Required account protection</span>
          <h1>Secure privileged access</h1>
          <p>
            PrincipalDesk requires an authenticator app before this account can reach customer or
            platform records.
          </p>
        </div>

        {!enrollment ? (
          <div className="mfa-enrollment-intro">
            <span className="icon-frame">
              <Smartphone aria-hidden="true" size={20} />
            </span>
            <div>
              <strong>Use any TOTP authenticator</strong>
              <p>Google Authenticator, Microsoft Authenticator and compatible apps work offline.</p>
            </div>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <Button disabled={submitting} onClick={() => void beginEnrollment()} type="button">
              {submitting ? "Preparing securely..." : "Set up authenticator"}
              <ArrowRight aria-hidden="true" size={16} />
            </Button>
          </div>
        ) : (
          <form
            className="auth-form mfa-enrollment-form"
            onSubmit={(event) => void verifyEnrollment(event)}
          >
            <div className="mfa-enrollment-qr">
              <img alt="PrincipalDesk authenticator enrollment QR code" src={enrollment.qrCode} />
              <div>
                <strong>Scan this private QR code</strong>
                <p>Then enter the current code shown in your authenticator app.</p>
                <small>Manual setup key</small>
                <code>{enrollment.secret}</code>
              </div>
            </div>
            <label>
              <span>Six-digit authenticator code</span>
              <span className="password-field">
                <input
                  autoComplete="one-time-code"
                  autoFocus
                  inputMode="numeric"
                  maxLength={6}
                  minLength={6}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  pattern="[0-9]{6}"
                  required
                  value={code}
                />
                <KeyRound aria-hidden="true" size={18} />
              </span>
            </label>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <Button disabled={submitting || code.length !== 6} type="submit">
              {submitting ? "Verifying..." : "Verify and continue"}
              <ArrowRight aria-hidden="true" size={16} />
            </Button>
            <Button
              disabled={submitting}
              onClick={() => void cancelEnrollment()}
              type="button"
              variant="quiet"
            >
              Start again
            </Button>
          </form>
        )}

        <Button onClick={() => void signOut()} type="button" variant="quiet">
          <LogOut aria-hidden="true" size={16} />
          Sign out safely
        </Button>
        <div className="auth-assurance">
          <ShieldCheck aria-hidden="true" size={17} />
          <span>No customer record is available until setup is complete</span>
        </div>
      </section>
      <aside className="auth-story">
        <div>
          <span className="quote-mark">“</span>
          <blockquote>Privileged access deserves a second proof of identity.</blockquote>
          <p>This one-time setup protects every PrincipalDesk organization you manage.</p>
        </div>
      </aside>
    </main>
  );
}
