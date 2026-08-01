import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@nizamhq/ui";
import { productConfig } from "@nizamhq/config";
import { BrandMark } from "../../components/BrandMark";

export function LandingPage() {
  return (
    <div className="public-page">
      <header className="public-header">
        <Link className="public-brand" to="/">
          <BrandMark />
          <strong>{productConfig.name}</strong>
        </Link>
        <nav aria-label="Public">
          <a href="#overview">Overview</a>
          <Link to="/security">Security</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/login">Sign in</Link>
          <Button asChild className="public-header__cta" size="compact">
            <Link to="/contact">
              Get access
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        </nav>
      </header>

      <main className="landing-main">
        <section className="hero-section" id="overview">
          <div className="hero-copy">
            <span className="eyebrow">One command desk for the whole staff day</span>
            <h1>{productConfig.headline}</h1>
            <p>{productConfig.supportLine}</p>

            <div className="hero-actions">
              <Button asChild>
                <Link to="/contact">
                  Get PrincipalDesk
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link to="/login">Sign in</Link>
              </Button>
            </div>

            <div className="hero-proof" aria-label="Product strengths">
              <span>
                <strong>Exception-first</strong>
                <small>See what needs a decision</small>
              </span>
              <span>
                <strong>Multi-campus ready</strong>
                <small>One view across every branch</small>
              </span>
              <span>
                <strong>Payroll-safe</strong>
                <small>Every change remains auditable</small>
              </span>
            </div>

            <div className="hero-assurance">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                <strong>Private by design</strong>
                <small>Role-based access, traceable actions, and protected staff records.</small>
              </span>
            </div>
          </div>

          <aside className="hero-workspace" aria-label="PrincipalDesk product preview">
            <div className="hero-workspace__top">
              <span>
                <small>Today</small>
                <strong>PrincipalDesk · Arooj Campus</strong>
              </span>
              <span className="mini-live">Live</span>
            </div>

            <div className="hero-metrics">
              <span>
                <small>Expected</small>
                <strong>24</strong>
              </span>
              <span>
                <small>Present</small>
                <strong>19</strong>
              </span>
              <span>
                <small>Attention</small>
                <strong>2</strong>
              </span>
            </div>

            <div className="hero-attention">
              <span className="hero-attention__icon">01</span>
              <div>
                <small>Payroll decision required</small>
                <strong>Missing check-in needs a decision</strong>
                <p>Evidence and policy context are ready for review.</p>
              </div>
              <span className="hero-attention__action">Review</span>
            </div>

            <div className="hero-row">
              <span className="hero-avatar">SH</span>
              <span>
                <strong>Syed Hussain</strong>
                <small>Academic coordination</small>
              </span>
              <span className="hero-status">
                <CheckCircle2 size={14} aria-hidden="true" /> Present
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

            <div className="hero-control-line">
              <span>Arooj Fatima</span>
              <strong>Principal view</strong>
              <small>Updated moments ago</small>
            </div>
          </aside>
        </section>

        <section className="trust-strip" aria-label="Product principles">
          <span>
            <strong>Live operational control</strong>
            <small>Attendance, leave, people, and payroll stay connected.</small>
          </span>
          <span>
            <strong>Decisions stay human</strong>
            <small>Principal authorization remains clear and accountable.</small>
          </span>
          <span>
            <strong>Built for Pakistan</strong>
            <small>PKR payroll, local time, and direct WhatsApp support.</small>
          </span>
        </section>
      </main>

      <footer className="public-footer">
        <span>© 2026 {productConfig.name}</span>
        <nav>
          <Link to="/contact">Contact</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </footer>
    </div>
  );
}
