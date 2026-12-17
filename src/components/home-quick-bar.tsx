import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Camera, Gift, MessageCircle, Phone, X } from "lucide-react";
import { SITE, telLink, whatsappLink } from "@/lib/site";

/**
 * Sticky WhatsApp quick-inquiry bar for the Home page. One tap opens a
 * pre-filled chat, the gift/photo paths, or a direct call.
 */
export function HomeQuickInquiryBar() {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    <aside className="quick-bar" aria-label="Quick studio enquiry">
      <div className="quick-bar__inner">
        <p className="quick-bar__text">
          <strong>Quick enquiry</strong> · Tell us the occasion, dates or frame size — the studio
          usually replies on WhatsApp within a few hours.
        </p>
        <div className="quick-bar__chips">
          <a
            className="quick-bar__chip quick-bar__chip--primary"
            href={whatsappLink(
              "Hello Rajmoti Studio! I have a quick enquiry — please guide me on photography sessions or a custom frame/gift.",
            )}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={14} aria-hidden /> WhatsApp us
          </a>
          <Link className="quick-bar__chip" to="/portfolios">
            <Camera size={14} aria-hidden /> Book a shoot
          </Link>
          <Link className="quick-bar__chip" to="/products">
            <Gift size={14} aria-hidden /> Order a frame (₹399+)
          </Link>
          <a className="quick-bar__chip quick-bar__chip--dark" href={telLink(SITE.whatsapp)}>
            <Phone size={14} aria-hidden /> Call studio
          </a>
          <button
            type="button"
            className="quick-bar__close"
            onClick={() => setVisible(false)}
            aria-label="Dismiss quick enquiry bar"
          >
            <X size={15} aria-hidden />
          </button>
        </div>
      </div>
    </aside>
  );
}
