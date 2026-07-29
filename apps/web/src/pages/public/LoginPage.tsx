import { useState, type SyntheticEvent } from "react";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@nizamhq/ui";
import { productConfig } from "@nizamhq/config";
import { useAuth } from "../../app/providers/AuthProvider";

export function LoginPage({
  recovery = false,
  invite = false
}: {
  recovery?: boolean;
  invite?: boolean;
}) {
  const { t } = useTranslation();
  const { state, signIn, requestPasswordReset, updatePassword, enterPilot, pilotAvailable } =
    useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const updatingPassword =
    recovery && new URLSearchParams(location.search).get("mode") === "update";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const locationState: unknown = location.state;
  const from =
    typeof locationState === "object" &&
    locationState !== null &&
    "from" in locationState &&
    typeof locationState.from === "string"
      ? locationState.from
      : "/app/today";

  if (state === "authenticated" && !recovery) return <Navigate replace to={from} />;

  const submit = async (event: SyntheticEvent<HTMLFormElement, SubmitEvent>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (updatingPassword) {
        if (password.length < 12 || password !== confirmation) {
          throw new Error("password_validation_failed");
        }
        await updatePassword(password);
        void navigate("/app/today", { replace: true });
      } else if (recovery) {
        await requestPasswordReset(email);
        setNotice("If this address is registered, a secure recovery link is on its way.");
      } else {
        await signIn(email, password);
      }
    } catch {
      setError(
        recovery
          ? "We could not complete that recovery step. Check the details and try again."
          : t("auth.invalid")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link className="public-brand" to="/">
          <span className="brand-mark">N</span>
          <strong>{productConfig.name}</strong>
        </Link>
        <div className="auth-copy">
          <span className="eyebrow">
            {recovery ? "Account recovery" : invite ? "Secure invitation" : "Institution workspace"}
          </span>
          <h1>
            {updatingPassword
              ? "Choose a new password"
              : recovery
                ? "Reset your password"
                : invite
                  ? "Accept your invitation"
                  : t("auth.welcome")}
          </h1>
          <p>
            {updatingPassword
              ? "Use at least 12 characters. Your new password takes effect immediately."
              : recovery
                ? "Enter your work email and we will send the next secure step."
                : invite
                  ? "Sign in with the invited email address to continue onboarding."
                  : t("auth.support")}
          </p>
        </div>
        <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
          {!updatingPassword ? (
            <label>
              <span>{t("auth.email")}</span>
              <input
                autoComplete="email"
                inputMode="email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </label>
          ) : null}
          {!recovery || updatingPassword ? (
            <label>
              <span>{updatingPassword ? "New password" : t("auth.password")}</span>
              <span className="password-field">
                <input
                  autoComplete={updatingPassword ? "new-password" : "current-password"}
                  minLength={updatingPassword ? 12 : 8}
                  name="password"
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
                <button
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((visible) => !visible)}
                  type="button"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
          ) : null}
          {updatingPassword ? (
            <label>
              <span>Confirm new password</span>
              <input
                autoComplete="new-password"
                minLength={12}
                name="password-confirmation"
                onChange={(event) => setConfirmation(event.target.value)}
                required
                type="password"
                value={confirmation}
              />
            </label>
          ) : null}
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="form-notice" role="status">
              {notice}
            </p>
          ) : null}
          <Button disabled={submitting} type="submit">
            {submitting
              ? "Working…"
              : updatingPassword
                ? "Save new password"
                : recovery
                  ? "Send recovery link"
                  : t("auth.signIn")}
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
          {!recovery ? (
            <Link className="text-link" to="/forgot-password">
              {t("auth.forgot")}
            </Link>
          ) : null}
        </form>
        {pilotAvailable && !recovery ? (
          <div className="pilot-entry">
            <span>or</span>
            <Button
              variant="secondary"
              onClick={() => {
                enterPilot();
              }}
            >
              {t("auth.localPilot")}
            </Button>
            <small>{t("auth.localPilotHint")}</small>
          </div>
        ) : null}
        <div className="auth-assurance">
          <ShieldCheck size={17} aria-hidden="true" />
          <span>Role-based access · audit trails · private records</span>
        </div>
      </section>
      <aside className="auth-story">
        <div>
          <span className="quote-mark">“</span>
          <blockquote>{productConfig.promise}</blockquote>
          <p>One calm workspace for the decisions that shape the staff day.</p>
        </div>
      </aside>
    </main>
  );
}
