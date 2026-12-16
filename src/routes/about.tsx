import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, MessageCircle, Phone } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { StudioMap } from "@/components/studio-map";
import { siteContentQuery } from "@/lib/queries";
import { absUrl, breadcrumbJsonLd } from "@/lib/seo";
import { directionsLink, SITE, telLink, whatsappLink } from "@/lib/site";

const TITLE = "Our Studio in Jetpur (Since 1982) | Rajmoti Studio";
const DESC =
  "Step inside Rajmoti Studio in Jetpur, Gujarat. Trusted since 1982 for gentle newborn and maternity sessions, family portraits, and archival photo restoration.";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { property: "og:url", content: absUrl("/about") },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: absUrl("/about") }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Our Studio", path: "/about" },
          ]),
        ),
      },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(siteContentQuery),
  component: About,
});

function About() {
  const { data: siteContent } = useSuspenseQuery(siteContentQuery);
  const about = (siteContent.about ?? {}) as {
    eyebrow?: string;
    heading?: string;
    body?: string;
    image?: string;
  };
  const contact = (siteContent.contact ?? {}) as {
    address?: string;
    hours?: string;
    phone?: string;
  };

  const eyebrow = about.eyebrow || "Our Studio · Jetpur Since 1982";
  const heading = about.heading || "Forty-two years of quiet craft in Jetpur.";
  const body =
    about.body ||
    "Rajmoti Studio began in Jetpur in 1982 with a simple promise: treat every family photograph as something their children will still hold decades later.\n\nWe work slowly and listen first. Whether you are bringing a two-week-old baby or gathering grandparents for an anniversary portrait, you never have to know how to pose—we guide every frame gently.\n\nFrom our single studio in Jetpur, we serve families across Saurashtra and photograph weddings on-location across Gujarat.";
  const address = contact.address?.trim() || SITE.location;
  const heroImage =
    about.image?.trim() || "/portfolio/family/49629b88e397352b10dd-large-49629b88e397.webp";

  return (
    <div className="editorial bg-[#FAF7F2] text-[#1C1917]">
      <SiteNav />
      <main>
        {/* Heritage Intro */}
        <section className="ed-wrap pb-20 pt-28 lg:pb-28 lg:pt-36">
          <div className="grid items-start gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <p className="ed-kicker">{eyebrow}</p>
              <h1>{heading}</h1>
              <div className="space-y-5 text-[15px] leading-relaxed text-[#4B463E]">
                {body.split(/\n\n+/).map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>
              <p className="text-xs font-medium text-[#736D62]">
                ગુજરાતીમાં વાતચીત અને સંપૂર્ણ માર્ગદર્શન ઉપલબ્ધ છે.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link to="/portfolios" className="ed-button">
                  See Our Photography <ArrowRight size={16} />
                </Link>
                <Link to="/packages" className="ed-text-button">
                  View Session Packages <ArrowUpRight size={16} />
                </Link>
              </div>
            </div>
            <div className="lg:col-span-6">
              <figure className="bg-[#F2ECE1] p-3 sm:p-4">
                <img
                  src={heroImage}
                  alt="Three generations photographed at Rajmoti Studio in Jetpur"
                  className="aspect-[4/5] w-full object-cover"
                />
                <figcaption className="mt-3 text-xs text-[#736D62]">
                  Rajmoti Studio · Jetpur, Gujarat
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* Studio Environment & Care */}
        <section className="border-y border-[#1C1917]/10 bg-[#F2ECE1]/70 py-20 lg:py-28">
          <div className="ed-wrap grid gap-12 lg:grid-cols-2">
            <article className="space-y-4 border-t border-[#B8860B]/40 pt-6">
              <p className="ed-kicker">Newborn &amp; Maternity Studio Comfort</p>
              <h2 className="font-display text-3xl text-[#1C1917]">
                Designed around a mother and baby&apos;s pace.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#4B463E]">
                New parents never need to worry about the clock inside our Jetpur studio. Our
                indoor shooting space is temperature-controlled, with sanitized wraps and props
                prepared before you arrive.
              </p>
              <ul className="space-y-2 pt-2 text-sm text-[#3F3A33]">
                <li>• Private changing and feeding space for mothers and newborns</li>
                <li>• Calm pauses whenever your baby needs feeding, rocking, or sleep</li>
                <li>• Free rescheduling if your little one isn&apos;t feeling well on shoot day</li>
              </ul>
            </article>

            <article className="space-y-4 border-t border-[#B8860B]/40 pt-6">
              <p className="ed-kicker">Archival Craftsmanship</p>
              <h2 className="font-display text-3xl text-[#1C1917]">
                Restoring old prints &amp; framing heirlooms in-house.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#4B463E]">
                Families also bring us torn, faded, or water-damaged photographs of elders that
                exist nowhere else. We restore them carefully without altering facial identity.
              </p>
              <ul className="space-y-2 pt-2 text-sm text-[#3F3A33]">
                <li>• Respectful Swargiya restoration with verified Gujarati Tithi plates</li>
                <li>• Hand-finished glassless acrylic and carved temple frames</li>
                <li>• Honest print proofs before final framing or delivery</li>
              </ul>
            </article>
          </div>
        </section>

        {/* Visit the Studio in Jetpur */}
        <section className="ed-wrap py-20 lg:py-28">
          <div className="mb-10 grid gap-8 lg:grid-cols-12 lg:items-end">
            <div className="space-y-3 lg:col-span-7">
              <p className="ed-kicker">Visit Us in Jetpur</p>
              <h2 className="font-display text-3xl text-[#1C1917] sm:text-4xl">
                One studio. Personal attention.
              </h2>
              <p className="text-[15px] text-[#4B463E]">{address}</p>
              {contact.hours?.trim() && (
                <p className="text-sm text-[#736D62]">{contact.hours}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-4 lg:col-span-5 lg:justify-end">
              <a
                href={whatsappLink("Hello Rajmoti Studio, I'd like to visit the studio in Jetpur.")}
                target="_blank"
                rel="noopener noreferrer"
                className="ed-button"
              >
                <MessageCircle size={16} aria-hidden /> WhatsApp Studio
              </a>
              <a href={telLink(contact.phone?.trim() || undefined)} className="ed-button outline">
                <Phone size={15} aria-hidden /> Call +91 94290 70317
              </a>
              <a
                className="ed-text-button"
                href={directionsLink(`${SITE.name}, ${address}`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Get directions <ArrowUpRight size={15} />
              </a>
            </div>
          </div>

          <StudioMap />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
