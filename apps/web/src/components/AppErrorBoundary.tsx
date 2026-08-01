import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@nizamhq/ui";
import { businessConfig, createWhatsAppUrl } from "@nizamhq/config";

type Props = { children: ReactNode };
type State = { failed: boolean; reference: string };

export class AppErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false, reference: "" };

  static getDerivedStateFromError(): State {
    return { failed: true, reference: crypto.randomUUID().slice(0, 8).toUpperCase() };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("PrincipalDesk application failure", {
      name: error.name,
      message: error.message,
      componentStack: info.componentStack,
      reference: this.state.reference
    });
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    const supportMessage = `${businessConfig.whatsapp.supportMessage} Error reference: ${this.state.reference}.`;
    return (
      <main className="fatal-error-page">
        <span className="icon-frame icon-frame--danger">
          <AlertTriangle aria-hidden="true" size={22} />
        </span>
        <span className="eyebrow">Safe recovery</span>
        <h1>PrincipalDesk needs a fresh start.</h1>
        <p>
          Your submitted records were not changed by this screen failure. Refresh the application
          and contact support if it happens again.
        </p>
        <small>Reference {this.state.reference}</small>
        <div>
          <Button onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" size={17} />
            Refresh application
          </Button>
          <Button asChild variant="secondary">
            <a href={createWhatsAppUrl(supportMessage)} rel="noreferrer" target="_blank">
              Contact support
            </a>
          </Button>
        </div>
      </main>
    );
  }
}
