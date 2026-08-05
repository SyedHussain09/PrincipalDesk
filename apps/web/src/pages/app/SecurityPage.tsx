import { KeyRound, LockKeyhole, MailCheck, ShieldCheck, UserRoundCheck } from "lucide-react";
import { Link } from "react-router";
import { Button, StatusBadge } from "@nizamhq/ui";
import { useAuth } from "../../app/providers/AuthProvider";

const protections = [
  {
    icon: KeyRound,
    title: "Strong password",
    description:
      "PrincipalDesk requires at least 12 characters with uppercase, lowercase, number and symbol checks."
  },
  {
    icon: MailCheck,
    title: "Verified recovery email",
    description:
      "Password recovery is sent only through the registered work email using a private, expiring link."
  },
  {
    icon: UserRoundCheck,
    title: "Role-based access",
    description:
      "Each person receives only the organization, branches and capabilities assigned to their role."
  },
  {
    icon: LockKeyhole,
    title: "Isolated organization data",
    description:
      "Database Row-Level Security and server checks prevent one customer from reading another customer's records."
  }
] as const;

export default function SecurityPage() {
  const { pilotMode } = useAuth();

  return (
    <main className="workspace-main security-page">
      <header className="security-header">
        <span className="operations-title__icon">
          <ShieldCheck aria-hidden="true" size={24} />
        </span>
        <div>
          <span className="eyebrow">Account protection</span>
          <h1>Simple, secure account access</h1>
          <p>
            Sign in with your work email and password. PrincipalDesk protects customer information
            through invitation-only accounts, strict roles and organization-level isolation.
          </p>
        </div>
      </header>

      <section className="security-status-card">
        <div>
          <span className="icon-frame">
            <ShieldCheck aria-hidden="true" size={19} />
          </span>
          <div>
            <h2>{pilotMode ? "Guided pilot session" : "Password sign-in is active"}</h2>
            <p>
              {pilotMode
                ? "Pilot mode uses demonstration records and does not open a real customer workspace."
                : "No authenticator application or six-digit code is required."}
            </p>
          </div>
        </div>
        <StatusBadge tone="positive">Ready</StatusBadge>
      </section>

      <section className="security-control-grid" aria-label="Account security controls">
        {protections.map((protection) => {
          const Icon = protection.icon;
          return (
            <article key={protection.title}>
              <span className="icon-frame">
                <Icon aria-hidden="true" size={18} />
              </span>
              <div>
                <h2>{protection.title}</h2>
                <p>{protection.description}</p>
              </div>
            </article>
          );
        })}
      </section>

      <section className="security-action-card">
        <div>
          <span className="eyebrow">Password care</span>
          <h2>Change it whenever access may be at risk</h2>
          <p>
            Use a unique password, never share it in WhatsApp or email, and use the recovery flow if
            you no longer remember it.
          </p>
        </div>
        <Button asChild variant="secondary">
          <Link to="/forgot-password">Reset password securely</Link>
        </Button>
      </section>
    </main>
  );
}
