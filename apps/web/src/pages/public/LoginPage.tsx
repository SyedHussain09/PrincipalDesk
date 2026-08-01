import { useState, type SyntheticEvent } from "react";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@nizamhq/ui";
import { businessConfig, createWhatsAppUrl, productConfig } from "@nizamhq/config";
import { BrandMark } from "../../components/BrandMark";
import { useAuth } from "../../app/providers/AuthProvider";

export function LoginPage({
  recovery = false,
  invite = false
}: {
  recovery?: boolean;
  invite?: boolean;
}) {
  const { t } = useTranslation();
  const {
    state,
    context,
    signIn,
    requestPasswordReset,
    updatePassword,
    enterPilot,
    pilotMode,
    pilotAvailable
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const inviteErrorParams = new URLSearchParams(location.hash.replace(/^#/, ""));
  const inviteLinkExpired =
    invite &&
    ["invite_not_found", "otp_expired"].includes(inviteErrorParams.get("error_code") ?? "");
  const updatingPassword =
    recovery && new URLSearchParams(location.search).get("mode") === "update";
  const acceptingInvite =
    invite && (state === "authenticated" || state === "mfa_enrollment_required");
  const choosingPassword = updatingPassword || acceptingInvite;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordChecks = [
    { label: "12 or more characters", met: password.length >= 12 },
    { label: "One lowercase letter", met: /[a-z]/.test(password) },
    { label: "One uppercase letter", met: /[A-Z]/.test(password) },
    { label: "One number", met: /[0-9]/.test(password) },
    { label: "One symbol, such as ! @ # or $", met: /[^A-Za-z0-9\s]/.test(password) }
  ];
  const locationState: unknown = location.state;
  const from =
    typeof locationState === "object" &&
    locationState !== null &&
    "from" in locationState &&
    typeof locationState.from === "string"
      ? locationState.from
      : context?.isPlatformAdmin && !pilotMode
        ? "/platform/tenants"
        : "/app/today";

  if (state === "authenticated" && !recovery && !invite) return <Navigate replace to={from} />;
  if (state === "mfa_enrollment_required" && !recovery && !invite) {
    return <Navigate replace to="/mfa/enroll" state={{ from }} />;
  }
  if (state === "mfa_required" && !recovery && !invite) {
    return <Navigate replace to="/mfa" state={{ from }} />;
  }

  const submit = async (event: SyntheticEvent<HTMLFormElement, SubmitEvent>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (choosingPassword) {
        if (passwordChecks.some((check) => !check.met)) throw new Error("password_rules_unmet");
        if (password !== confirmation) throw new Error("passwords_do_not_match");
        await updatePassword(password);
        void navigate("/login", { replace: true });
      } else if (recovery) {
        await requestPasswordReset(email);
        setNotice("If this address is registered, a secure recovery link is on its way.");
      } else {
        await signIn(email, password);
      }
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "unknown_error";
      setError(
        choosingPassword
          ? code === "password_rules_unmet" || code === "weak_password"
            ? "Complete every password requirement shown below."
            : code === "passwords_do_not_match"
              ? "The two passwords do not match. Re-enter the confirmation carefully."
              : "We could not activate the account. Keep this page open and contact PrincipalDesk support."
          : recovery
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
          <BrandMark />
          <strong>{productConfig.name}</strong>
        </Link>
        <div className="auth-copy">
          <span className="eyebrow">
            {recovery ? "Account recovery" : invite ? "Secure invitation" : "Institution workspace"}
          </span>
          <h1>
            {inviteLinkExpired
              ? "This invitation link has expired"
              : choosingPassword
                ? acceptingInvite
                  ? "Secure your new account"
                  : "Choose a new password"
                : recovery
                  ? "Reset your password"
                  : invite
                    ? "Accept your invitation"
                    : t("auth.welcome")}
          </h1>
          <p>
            {inviteLinkExpired
              ? "Invitation links are private and single-use. Your administrator account and access remain safe. Ask PrincipalDesk support for a fresh invitation."
              : choosingPassword
                ? acceptingInvite
                  ? "Choose at least 12 characters to activate your PrincipalDesk workspace."
                  : "Use at least 12 characters. Your new password takes effect immediately."
                : recovery
                  ? "Enter your work email and we will send the next secure step."
                  : invite
                    ? "Sign in with the invited email address to continue onboarding."
                    : t("auth.support")}
          </p>
        </div>
        {inviteLinkExpired ? (
          <div className="auth-form invite-expired-card" role="alert">
            <p>
              Open only the newest email link. Older invitations stop working as soon as they
              expire, are used, or are opened by an email security scanner.
            </p>
            <Button onClick={() => void navigate("/login")} type="button">
              Return to secure sign in
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
            <a
              className="text-link"
              href={createWhatsAppUrl(businessConfig.whatsapp.supportMessage)}
              rel="noreferrer"
              target="_blank"
            >
              Contact PrincipalDesk support
            </a>
          </div>
        ) : (
          <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
            {!choosingPassword ? (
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
            {!recovery || choosingPassword ? (
              <label>
                <span>{choosingPassword ? "New password" : t("auth.password")}</span>
                <span className="password-field">
                  <input
                    aria-describedby={choosingPassword ? "password-requirements" : undefined}
                    autoComplete={choosingPassword ? "new-password" : "current-password"}
                    minLength={choosingPassword ? 12 : 8}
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
            {choosingPassword ? (
              <ul
                aria-label="Password requirements"
                className="password-requirements"
                id="password-requirements"
              >
                {passwordChecks.map((check) => (
                  <li className={check.met ? "is-met" : undefined} key={check.label}>
                    <span aria-hidden="true">{check.met ? "✓" : "○"}</span>
                    {check.label}
                  </li>
                ))}
              </ul>
            ) : null}
            {choosingPassword ? (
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
                {confirmation ? (
                  <small
                    className={
                      password === confirmation
                        ? "password-match-status is-met"
                        : "password-match-status"
                    }
                    role="status"
                  >
                    {password === confirmation
                      ? "✓ Passwords match"
                      : "○ Passwords do not match yet"}
                  </small>
                ) : null}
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
                : choosingPassword
                  ? acceptingInvite
                    ? "Activate account"
                    : "Save new password"
                  : recovery
                    ? "Send recovery link"
                    : t("auth.signIn")}
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
            {!recovery && !choosingPassword ? (
              <Link className="text-link" to="/forgot-password">
                {t("auth.forgot")}
              </Link>
            ) : null}
          </form>
        )}
        {pilotAvailable && !recovery ? (
          <div className="pilot-entry">
            <span>or</span>
            <Button
              variant="secondary"
              onClick={() => {
                enterPilot();
                void navigate("/app/today", { replace: true });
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
