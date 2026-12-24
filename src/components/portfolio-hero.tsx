import { Link } from "@tanstack/react-router";
import { ArrowRight, MessageCircle, Phone } from "lucide-react";
import { telLink, whatsappLink } from "@/lib/site";
import "@/features/editorial/portfolio-refresh.css";

type Crumb = { label: string; to?: string; params?: Record<string, string> };

type Props = {
  eyebrow?: string;
  title: string;
  description?: string | null;
  /** Cover photograph shown whole, at its own shape, beside the heading. */
  coverUrl?: string | null;
  /** "48 photographs" style meta line. */
  meta?: string;
  crumbs?: Crumb[];
  whatsappMessage?: string;
  session?: string;
};

/** Masthead for category pages, in the Packages design. */
export function PortfolioHero({ eyebrow, title, description, coverUrl, meta, crumbs = [], whatsappMessage, session }: Props) {
  const cover = coverUrl && !coverUrl.startsWith("/demo/") ? coverUrl : null;
  return (
    <header className={`pg-intro${cover ? " has-photo" : ""}`}>
      <div>
        {crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="pg-crumbs">
            {crumbs.map((c, i) => (
              <span key={`${c.label}-${i}`}>
                {i > 0 && <span aria-hidden>/ </span>}
                {c.to ? <Link to={c.to} params={c.params as never}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
              </span>
            ))}
          </nav>
        )}
        {eyebrow && <p className="ed-kicker">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="ed-copy">{description}</p>}
        {meta && <p className="pg-meta">{meta}</p>}
        <div className="pg-actions">
          <Link to="/contact" search={{ session }} className="ed-button">
            Enquire about a session <ArrowRight size={16} aria-hidden />
          </Link>
          <a href={whatsappLink(whatsappMessage)} target="_blank" rel="noopener noreferrer" className="ed-button outline">
            <MessageCircle size={16} aria-hidden /> WhatsApp
          </a>
          <a href={telLink()} className="ed-text-button">
            <Phone size={15} aria-hidden /> Call the studio
          </a>
        </div>
      </div>
      {cover && <img src={cover} alt="" fetchPriority="high" decoding="async" />}
    </header>
  );
}
