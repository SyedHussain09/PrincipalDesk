import { MessageCircleMore } from "lucide-react";
import { businessConfig, createWhatsAppUrl } from "@nizamhq/config";

export function FloatingWhatsApp() {
  const url = createWhatsAppUrl(businessConfig.whatsapp.supportMessage);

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
