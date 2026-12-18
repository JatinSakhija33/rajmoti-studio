import { HOME_FAQ } from "@/lib/home-answers";

/** Visible FAQ; the identical text is emitted as FAQPage JSON-LD on the route. */
export function HomeFaq() {
  return (
    <section className="ed-wrap ed-section warm-faq" aria-labelledby="faq-heading">
      <div className="warm-head" data-reveal>
        <h2 id="faq-heading">
          Questions families <em>ask</em> us
        </h2>
      </div>
      <div className="warm-faq__list" data-reveal-stagger>
        {HOME_FAQ.map((item, index) => (
          <details key={item.q} open={index === 0}>
            <summary>
              <h3>{item.q}</h3>
            </summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
