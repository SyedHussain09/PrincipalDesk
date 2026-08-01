import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Clock3,
  Copy,
  Mail,
  MapPin,
  MessageCircleMore,
  ShieldCheck
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router";
import { Button } from "@nizamhq/ui";
import { businessConfig, createWhatsAppUrl, productConfig } from "@nizamhq/config";
import { BrandMark } from "../../components/BrandMark";

export function ContactPage() {
  const [copied, setCopied] = useState(false);
  const salesUrl = createWhatsAppUrl(businessConfig.whatsapp.salesMessage);

  const copyNumber = async () => {
    try {
      await navigator.clipboard.writeText(businessConfig.whatsapp.displayNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = salesUrl;
    }
  };

  return (
    <main className="contact-page">
      <header className="contact-header">
        <Link className="public-brand" to="/">
          <BrandMark />
          <strong>{productConfig.name}</strong>
        </Link>
        <Link className="contact-back" to="/">
          <ArrowLeft aria-hidden="true" size={16} />
          Back to PrincipalDesk
        </Link>
      </header>

      <section className="contact-hero">
        <div className="contact-copy">
          <span className="eyebrow">Sales, onboarding and support</span>
          <h1>Let&apos;s set up PrincipalDesk for your organization.</h1>
          <p>
            Speak directly with the PrincipalDesk team about monthly or yearly access, onboarding,
            campus setup and ongoing support. Pricing and payment arrangements are handled privately
            through conversation; there is no public checkout.
          </p>
          <div className="contact-actions">
            <Button asChild>
              <a href={salesUrl} rel="noreferrer" target="_blank">
                <MessageCircleMore aria-hidden="true" size={18} />
                Continue on WhatsApp
              </a>
            </Button>
            <button className="contact-copy-number" onClick={() => void copyNumber()} type="button">
              {copied ? (
                <Check aria-hidden="true" size={17} />
              ) : (
                <Copy aria-hidden="true" size={17} />
              )}
              {copied ? "Number copied" : businessConfig.whatsapp.displayNumber}
            </button>
            <Button asChild variant="secondary">
              <a href={`mailto:${businessConfig.supportEmail}`}>
                <Mail aria-hidden="true" size={17} />
                Email support
              </a>
            </Button>
          </div>
          <div className="contact-facts">
            <span>
              <Clock3 aria-hidden="true" size={17} />
              {businessConfig.supportAvailability} WhatsApp contact
            </span>
            <span>
              <MapPin aria-hidden="true" size={17} />
              {businessConfig.addressLabel}
            </span>
            <span>
              <ShieldCheck aria-hidden="true" size={17} />
              Private subscription discussion
            </span>
            <span>
              <Mail aria-hidden="true" size={17} />
              {businessConfig.supportEmail}
            </span>
          </div>
        </div>

        <aside className="whatsapp-qr-card" aria-label="PrincipalDesk WhatsApp QR code">
          <div className="whatsapp-qr-card__top">
            <span className="whatsapp-brand-icon">
              <MessageCircleMore aria-hidden="true" size={24} />
            </span>
            <div>
              <small>PRINCIPALDESK WHATSAPP</small>
              <strong>{businessConfig.whatsapp.businessDisplayName}</strong>
            </div>
          </div>
          <div className="whatsapp-qr">
            <QRCodeSVG
              bgColor="#ffffff"
              fgColor="#103d34"
              level="H"
              marginSize={2}
              size={224}
              title="Scan to contact PrincipalDesk on WhatsApp"
              value={salesUrl}
            />
          </div>
          <p>Scan with your phone camera to start a private sales conversation.</p>
          <strong>{businessConfig.whatsapp.displayNumber}</strong>
        </aside>
      </section>

      <section className="contact-process" aria-labelledby="contact-process-title">
        <span className="eyebrow">A simple client journey</span>
        <h2 id="contact-process-title">
          From first conversation to a live organization workspace.
        </h2>
        <div>
          {[
            ["01", "Discuss", "Tell us about your organization, campuses and staff."],
            ["02", "Configure", "We prepare your secure organization, roles and policies."],
            ["03", "Review", "Your owner checks the setup with approved test records."],
            ["04", "Activate", "We confirm the subscription and enable live access."]
          ].map(([number, title, body]) => (
            <article key={number}>
              <span>{number}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
