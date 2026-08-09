import { MessageCircleMore } from "lucide-react";
import { businessConfig, createWhatsAppUrl } from "@nizamhq/config";
import { useLocation } from "react-router";

export function FloatingWhatsApp() {
  const { pathname } = useLocation();
  const url = createWhatsAppUrl(businessConfig.whatsapp.supportMessage);
  if (/^\/(app|me|platform)(\/|$)/.test(pathname)) return null;

  return (
    <aside aria-label="Quick support" className="floating-support">
      <a
        aria-label={`Contact ${businessConfig.whatsapp.businessDisplayName} on WhatsApp`}
        className="floating-whatsapp"
        href={url}
        rel="noreferrer"
        target="_blank"
      >
        <MessageCircleMore aria-hidden="true" size={22} />
        <span>WhatsApp</span>
      </a>
    </aside>
  );
}
