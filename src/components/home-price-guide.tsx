import { Link } from "@tanstack/react-router";
import { WhatsAppGlyph } from "@/components/whatsapp-glyph";
import { homePrices } from "@/lib/home-answers";
import { useSessionCatalogue } from "@/lib/session-catalogue";
import { waMessage, whatsappLink } from "@/lib/site";
import { useHomeContent } from "./home-content";

/** Question-led price guide: a direct answer, then a real HTML table. */
export function HomePriceGuide() {
  const rows = homePrices(useSessionCatalogue());
  const groups = [...new Set(rows.map((row) => row.group))];
  const { prices } = useHomeContent();
  return (
    <section className="ed-wrap ed-section warm-prices" aria-labelledby="prices-heading">
      <div className="warm-prices__grid">
        <div className="warm-head" data-reveal>
          <h2 id="prices-heading">
            {prices.heading} <em>{prices.heading_italic}</em>?
          </h2>
          <p className="warm-answer">{prices.intro}</p>
          <div className="ed-actions">
            <a
              className="ed-button warm-btn warm-btn--wa"
              href={whatsappLink(waMessage.booking())}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppGlyph size={17} /> {prices.button}
            </a>
            <Link to="/packages" className="ed-text-button">
              {prices.link_label}
            </Link>
          </div>
        </div>
        <div className="warm-table-wrap" data-reveal>
          <table className="warm-table">
            <caption>{prices.caption}</caption>
            <thead>
              <tr>
                <th scope="col">Package</th>
                <th scope="col">What you get</th>
                <th scope="col">Price</th>
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group}>
                <tr className="warm-table__group">
                  <th scope="rowgroup" colSpan={3}>
                    {group}
                  </th>
                </tr>
                {rows.filter((row) => row.group === group).map((row) => (
                  <tr key={row.item}>
                    <th scope="row">{row.item}</th>
                    <td>{row.includes}</td>
                    <td className="warm-table__price">{row.price}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </div>
    </section>
  );
}
