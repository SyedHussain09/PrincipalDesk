import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Download, MonitorSmartphone, RefreshCw, ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@nizamhq/ui";
import { productConfig } from "@nizamhq/config";
import { fetchReleaseManifest } from "../../app/releases";
import { runtimeConfig } from "../../app/runtimeConfig";
import { BrandMark } from "../../components/BrandMark";

export function InstallPage() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const releaseQuery = useQuery({
    queryKey: ["principaldesk-release"],
    queryFn: ({ signal }) => fetchReleaseManifest(signal),
    staleTime: 60_000
  });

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
        'Use your browser menu and choose "Install PrincipalDesk" or "Add to Home Screen". The option appears after installability checks pass.'
      );
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setMessage(
      choice.outcome === "accepted"
        ? "Installation accepted. PrincipalDesk will appear with your installed apps."
        : "Installation was dismissed; you can start it again whenever you are ready."
    );
    setInstallPrompt(null);
  }

  const release = releaseQuery.data;
  const signedAndroidAvailable = release?.available === true && Boolean(release.downloadUrl);

  return (
    <main className="document-page install-page">
      <Link className="public-brand" to="/">
        <BrandMark />
        <strong>{productConfig.name}</strong>
      </Link>
      <article>
        <span className="icon-frame">
          <MonitorSmartphone size={22} />
        </span>
        <span className="eyebrow">Install PrincipalDesk</span>
        <h1>One secure workspace on every device.</h1>
        <p className="document-lead">
          Use the automatically updated web app or the verified PrincipalDesk APK. Both connect to
          the same isolated organization workspace.
        </p>
        <div className="install-options">
          <section>
            <h2>Web app</h2>
            <p>
              Recommended for desktop and mobile. It launches like an app and receives the newest
              web release automatically.
            </p>
            <Button onClick={() => void installWebApp()}>
              <Download size={16} /> Install web app
            </Button>
          </section>
          <section>
            <h2>Signed Android APK</h2>
            <p>
              One verified PrincipalDesk APK works for every customer organization. Updates keep the
              same package identity and signing certificate.
            </p>
            {signedAndroidAvailable && release.downloadUrl ? (
              <Button asChild variant="secondary">
                <a href={release.downloadUrl} rel="noreferrer" target="_blank">
                  <Download size={16} /> Download APK {release.version}
                </a>
              </Button>
            ) : (
              <Button
                onClick={() =>
                  setMessage(
                    "The signed production APK is not published yet. Use the web app now; this button activates only after signing and clean-device verification."
                  )
                }
                variant="secondary"
              >
                <RefreshCw size={16} /> APK release pending
              </Button>
            )}
            {release?.available ? (
              <dl className="release-integrity">
                <div>
                  <dt>Version</dt>
                  <dd>
                    {release.version} ({release.versionCode})
                  </dd>
                </div>
                <div>
                  <dt>SHA-256</dt>
                  <dd>{release.sha256}</dd>
                </div>
              </dl>
            ) : null}
          </section>
        </div>
        <section className="install-release-policy">
          <div>
            <CheckCircle2 aria-hidden="true" size={19} />
            <span>
              <strong>One product, every client</strong>
              <small>
                Customers sign into the same secure app; tenant isolation selects only their
                organization.
              </small>
            </span>
          </div>
          <div>
            <RefreshCw aria-hidden="true" size={19} />
            <span>
              <strong>Clear updates</strong>
              <small>
                Web/PWA releases update through the service worker. APK releases show an in-app
                notice and remain protected by the original signing key.
              </small>
            </span>
          </div>
        </section>
        <p className="install-note">
          <ShieldCheck size={17} />
          Official downloads are listed only at {runtimeConfig.publicSiteUrl}/install. Payroll
          approval, policy activation and role changes always require an online connection.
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
