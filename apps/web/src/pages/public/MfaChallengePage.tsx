import { useState, type SyntheticEvent } from "react";
import { ArrowRight, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { Navigate, useLocation } from "react-router";
import { Button } from "@nizamhq/ui";
import { productConfig } from "@nizamhq/config";
import { useAuth } from "../../app/providers/AuthProvider";
import { BrandMark } from "../../components/BrandMark";
import { LoadingScreen } from "../../components/LoadingScreen";

export function MfaChallengePage() {
  const { state, verifyMfa, signOut } = useAuth();
  const location = useLocation();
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

  if (state === "authenticated") return <Navigate replace to={destination} />;
  if (state === "mfa_enrollment_required") {
    return <Navigate replace to="/mfa/enroll" state={{ from: destination }} />;
  }
  if (state === "anonymous") return <Navigate replace to="/login" />;
  if (state === "loading") return <LoadingScreen />;

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await verifyMfa(code);
    } catch {
      setError("That authenticator code was not accepted. Use the current six-digit code.");
      setCode("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <div className="public-brand">
          <BrandMark />
          <strong>{productConfig.name}</strong>
        </div>
        <div className="auth-copy">
          <span className="eyebrow">Protected sign-in</span>
          <h1>Verify your identity</h1>
          <p>Enter the current six-digit code from your authenticator app.</p>
        </div>
        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          <label>
            <span>Authenticator code</span>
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
            {submitting ? "Verifying..." : "Continue securely"}
            <ArrowRight aria-hidden="true" size={16} />
          </Button>
          <Button onClick={() => void signOut()} type="button" variant="quiet">
            <LogOut aria-hidden="true" size={16} />
            Sign out
          </Button>
        </form>
        <div className="auth-assurance">
          <ShieldCheck aria-hidden="true" size={17} />
          <span>Multi-factor verification protects privileged records</span>
        </div>
      </section>
      <aside className="auth-story">
        <div>
          <span className="quote-mark">“</span>
          <blockquote>Strong access controls protect every organization workspace.</blockquote>
          <p>PrincipalDesk verifies privileged users before granting access.</p>
        </div>
      </aside>
    </main>
  );
}
