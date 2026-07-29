import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@nizamhq/ui";
import { productConfig } from "@nizamhq/config";

export function LandingPage() {
  return (
    <div className="public-page">
      <header className="public-header">
        <Link className="public-brand" to="/">
          <span className="brand-mark">N</span>
          <strong>{productConfig.name}</strong>
        </Link>
        <nav aria-label="Public">
          <Link to="/security">Security</Link>
          <Link to="/login">Sign in</Link>
          <Button asChild size="compact">
            <Link to="/login">
              Start a guided pilot
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        </nav>
      </header>
      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <span className="eyebrow">Staff operations & payroll control</span>
            <h1>{productConfig.headline}</h1>
            <p>{productConfig.supportLine}</p>
            <div className="hero-actions">
              <Button asChild>
                <Link to="/login">
                  Start a guided pilot
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </Button>
              <span>
                <ShieldCheck size={17} aria-hidden="true" />
                Built for clear authority and auditable decisions
              </span>
            </div>
          </div>
          <div className="hero-workspace" aria-label="Product preview">
            <div className="hero-workspace__top">
              <span>Today · Gulberg Campus</span>
              <span className="mini-live">Live</span>
            </div>
            <div className="hero-metrics">
              <span>
                <small>Expected</small>
                <strong>28</strong>
              </span>
              <span>
                <small>Present</small>
                <strong>24</strong>
              </span>
              <span>
                <small>Attention</small>
                <strong>3</strong>
              </span>
            </div>
            <div className="hero-attention">
              <span className="hero-attention__icon">01</span>
              <div>
                <small>PAYROLL BLOCKING</small>
                <strong>Missing check-in needs a decision</strong>
                <p>Evidence and policy context are ready for review.</p>
              </div>
            </div>
            <div className="hero-row">
              <span className="hero-avatar">HF</span>
              <span>
                <strong>Hamza Farooq</strong>
                <small>Academic coordination</small>
              </span>
              <span className="hero-status">
                <CheckCircle2 size={14} /> Present
              </span>
            </div>
            <div className="hero-payroll">
              <span>
                <small>July payroll</small>
                <strong>97% attendance resolved</strong>
              </span>
              <span className="progress-track">
                <span style={{ width: "97%" }} />
              </span>
            </div>
          </div>
        </section>
        <section className="trust-strip" aria-label="Product principles">
          <span>Exception-first daily control</span>
          <span>Deterministic policy rules</span>
          <span>Every rupee explained</span>
          <span>Human authorization retained</span>
        </section>
      </main>
      <footer className="public-footer">
        <span>© 2026 {productConfig.name}</span>
        <nav>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </footer>
    </div>
  );
}
