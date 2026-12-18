import { Link } from "@tanstack/react-router";
import { WhatsAppGlyph } from "@/components/whatsapp-glyph";
import { HOME_FAQ, HOME_PRICES } from "@/lib/home-answers";
import { waMessage, whatsappLink } from "@/lib/site";

/** Question-led price guide: a direct answer, then a real HTML table. */
export function HomePriceGuide() {
  const groups = [...new Set(HOME_PRICES.map((row) => row.group))];
  const babyAnswer = HOME_FAQ[1].a;
  return (
    <section className="ed-wrap ed-section warm-prices" aria-labelledby="prices-heading">
      <div className="warm-prices__grid">
        <div className="warm-head" data-reveal>
          <h2 id="prices-heading">
            How much does a photoshoot cost in <em>Jetpur</em>?
          </h2>
          <p className="warm-answer">{babyAnswer}</p>
          <div className="ed-actions">
            <a
              className="ed-button warm-btn warm-btn--wa"
              href={whatsappLink(waMessage.booking())}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppGlyph size={17} /> Book a slot on WhatsApp
            </a>
            <Link to="/packages" className="ed-text-button">
              See packages & book
            </Link>
          </div>
        </div>
        <div className="warm-table-wrap" data-reveal>
          <table className="warm-table">
            <caption>Rajmoti Studio photoshoot prices in Jetpur, 2026</caption>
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
                {HOME_PRICES.filter((row) => row.group === group).map((row) => (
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
