import { useHomeContent } from "./home-content";

/** Visible FAQ; the identical text is emitted as FAQPage JSON-LD beside it. */
export function HomeFaq() {
  const { faq } = useHomeContent();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
  return (
    <section className="ed-wrap ed-section warm-faq" aria-labelledby="faq-heading">
      <script
        type="application/ld+json"
        // Escaping "<" stops saved text from closing the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <div className="warm-head" data-reveal>
        <h2 id="faq-heading">
          {faq.heading} <em>{faq.heading_italic}</em> {faq.heading_end}
        </h2>
      </div>
      <div className="warm-faq__list" data-reveal-stagger>
        {faq.items.map((item, index) => (
          <details key={index} open={index === 0}>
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
