import { useEffect, useState } from "react";
import { Download, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@nizamhq/ui";
import { productConfig } from "@nizamhq/config";

export function InstallPage() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const capturePrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", capturePrompt);
    return () => window.removeEventListener("beforeinstallprompt", capturePrompt);
  }, []);

  async function installWebApp() {
    if (!installPrompt) {
      setMessage(
        "Use your browser menu and choose “Install NizamHQ” or “Add to Home Screen”. The option appears after installability checks pass."
      );
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setMessage(
      choice.outcome === "accepted"
        ? "Installation accepted. NizamHQ will appear with your installed apps."
        : "Installation was dismissed; you can start it again whenever you are ready."
    );
    setInstallPrompt(null);
  }

  return (
    <main className="document-page install-page">
      <Link className="public-brand" to="/">
        <span className="brand-mark">N</span>
        <strong>{productConfig.name}</strong>
      </Link>
      <article>
        <span className="icon-frame">
          <MonitorSmartphone size={22} />
        </span>
        <span className="eyebrow">Install NizamHQ</span>
        <h1>Your daily workspace, ready when you are.</h1>
        <p className="document-lead">
          Install the secure web application for faster launch and limited offline attendance
          capture.
        </p>
        <div className="install-options">
          <section>
            <h2>Web app</h2>
            <p>Use your browser install control to add NizamHQ to this device.</p>
            <Button onClick={() => void installWebApp()}>
              <Download size={16} /> Install web app
            </Button>
          </section>
          <section>
            <h2>Managed Windows & Android</h2>
            <p>
              Signed organization-managed builds are distributed through an authorized
              administrator.
            </p>
            <Button
              onClick={() =>
                setMessage(
                  "Managed installers must be signed and distributed by your organization administrator. Ask them for the approved Windows MSI/NSIS or Android AAB release."
                )
              }
              variant="secondary"
            >
              View managed-install steps
            </Button>
          </section>
        </div>
        <p className="install-note">
          <ShieldCheck size={17} />
          Payroll approval, policy activation and role changes always require an online connection.
        </p>
        {message ? (
          <p className="operations-notice" role="status">
            {message}
          </p>
        ) : null}
      </article>
    </main>
  );
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};
