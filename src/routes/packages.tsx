import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Camera, Clock3, Home, MessageCircle } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { canonicalFor } from "@/lib/seo";
import { packagesQuery } from "@/lib/queries";
import { formatPrice, waMessage, whatsappLink } from "@/lib/site";
import { publishedPackages, type PublicPackage } from "@/lib/published-packages";

export const Route = createFileRoute("/packages")({
  head: () => ({
    meta: [
      { title: "Session Packages & Pricing in Jetpur — Rajmoti Studio" },
      {
        name: "description",
        content:
          "Clear photography packages and pricing in Jetpur for maternity, newborn baby, family, wedding and cinematic reel sessions.",
      },
    ],
    links: canonicalFor("/packages").links,
  }),
  component: Packages,
});

const primary = [
  {
    slug: "maternity",
    title: "Maternity",
    session: "Maternity",
    where: "Jetpur indoor studio or nearby outdoor",
  },
  { slug: "baby", title: "Newborn & Baby", session: "Baby", where: "Warm Jetpur indoor studio" },
  {
    slug: "family",
    title: "Family & Milestones",
    session: "Family",
    where: "Jetpur studio or home/outdoor",
  },
  {
    slug: "wedding",
    title: "Weddings & Films",
    session: "Wedding",
    where: "Jetpur & across Gujarat on-location",
  },
  {
    slug: "cinematic-reels",
    title: "Reels & Portraits",
    session: "Cinematic reels",
    where: "Jetpur studio or on-location",
  },
];

const WHERE_BY_SLUG: Record<string, string> = {
  maternity: "Jetpur studio or nearby outdoor",
  baby: "Temperature-controlled Jetpur studio",
  family: "Jetpur studio or chosen location",
  wedding: "Jetpur & Gujarat on-location",
  "cinematic-reels": "Jetpur studio or outdoor location",
};

function Packages() {
  const { data } = useQuery(packagesQuery);
  const catalogue: PublicPackage[] = data?.length ? data : publishedPackages;
  const sections = new Map(
    primary.map((entry) => [entry.slug, { ...entry, items: [] as PublicPackage[] }]),
  );
  for (const item of catalogue) {
    const category =
      item.categories ??
      (item.slug.endsWith("-cinematic-reel")
        ? { slug: "cinematic-reels", name: "Reels & Portraits" }
        : { slug: "other", name: "Other sessions" });
    const section = sections.get(category.slug) ?? {
      slug: category.slug,
      title: category.name,
      session: category.name,
      where: WHERE_BY_SLUG[category.slug] ?? "Jetpur studio",
      items: [],
    };
    section.items.push(item);
    sections.set(category.slug, section);
  }
  const collections = Array.from(sections.values()).filter((section) => section.items.length > 0);

  return (
    <div className="editorial bg-[#FAF7F2] text-[#1C1917]">
      <SiteNav />
      <main>
        <header className="ed-wrap pb-12 pt-28 lg:pb-16 lg:pt-36">
          <p className="ed-kicker">Session Packages · Jetpur, Gujarat</p>
          <h1 className="max-w-3xl">
            Honest pricing, <em>zero surprises.</em>
          </h1>
          <p className="ed-copy">
            Every package shows session time, where we shoot, and what you take home—so you can plan
            comfortably with your family.
          </p>

          {/* Category jump pills */}
          <nav aria-label="Jump to a package category" className="mt-8 flex flex-wrap gap-2">
            {collections.map(({ slug, title }) => (
              <a
                key={slug}
                href={"#" + slug}
                className="rounded-full border border-[#1C1917]/15 bg-[#FAF7F2] px-4 py-2 text-xs font-medium text-[#1C1917] transition hover:bg-[#F2ECE1]"
              >
                {title}
              </a>
            ))}
          </nav>
        </header>

        {/* Parent & Couple Reassurance Strip */}
        <section className="border-y border-[#1C1917]/10 bg-[#F2ECE1]/70 py-10">
          <div className="ed-wrap grid gap-8 md:grid-cols-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#B8860B]">
                Flexible for Parents
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#3F3A33]">
                Free rescheduling if baby isn&apos;t feeling well. We never rush a tired child.
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#B8860B]">
                Private Studio Comfort
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#3F3A33]">
                Temperature-controlled Jetpur room with private feeding and changing space, plus
                sanitized wraps and props.
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#B8860B]">
                Outfits &amp; Guidance
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#3F3A33]">
                Bring your own outfits or choose from our studio themes. ગુજરાતીમાં સંપૂર્ણ માર્ગદર્શન
                ઉપલબ્ધ છે.
              </p>
            </div>
          </div>
        </section>

        {/* Package Sections */}
        <div className="ed-wrap space-y-20 py-16 lg:py-24">
          {collections.map(({ slug, title, session, where, items }) => (
            <section
              id={slug}
              key={slug}
              aria-labelledby={slug + "-title"}
              className="scroll-mt-24"
            >
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#1C1917]/10 pb-4">
                <div>
                  <h2
                    id={slug + "-title"}
                    className="font-display text-3xl text-[#1C1917] sm:text-4xl"
                  >
                    {title}
                  </h2>
                  <p className="mt-1 text-xs text-[#736D62]">{where}</p>
                </div>
                <p className="text-xs font-medium text-[#736D62]">
                  {items.length} {items.length === 1 ? "package" : "packages"}
                </p>
              </div>

              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                  <PackageCard
                    key={item.slug}
                    item={item}
                    session={session}
                    where={WHERE_BY_SLUG[item.categories?.slug ?? slug] ?? where}
                  />
                ))}
              </div>
            </section>
          ))}

          {/* Calm Custom Session Invitation */}
          <section className="border border-[#1C1917]/10 bg-[#F2ECE1]/70 p-8 sm:p-12">
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-xl space-y-2">
                <p className="ed-kicker">Custom Celebrations</p>
                <h2 className="font-display text-3xl text-[#1C1917]">
                  Planning a multi-day wedding or combined family session?
                </h2>
                <p className="text-sm leading-relaxed text-[#4B463E]">
                  Tell us your dates and family size—we will put together a clear, no-pressure
                  estimate over WhatsApp or at our Jetpur studio.
                </p>
              </div>
              <Link className="ed-button" to="/contact">
                Ask the Studio <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function PackageCard({
  item,
  session,
  where,
}: {
  item: PublicPackage;
  session: string;
  where: string;
}) {
  const features = [...item.package_features].sort((a, b) => a.display_order - b.display_order);
  return (
    <article className="flex flex-col justify-between border border-[#1C1917]/12 bg-white p-7">
      <div>
        <div className="flex items-baseline justify-between gap-4 border-b border-[#1C1917]/10 pb-4">
          <h3 className="font-display text-2xl text-[#1C1917]">{item.name.trim()}</h3>
          <strong className="shrink-0 font-display text-2xl font-normal text-[#B8860B]">
            {typeof item.price === "number" && item.price > 0
              ? formatPrice(item.price, item.currency)
              : "Custom quote"}
          </strong>
        </div>

        {/* Silent questions answered clearly */}
        <dl className="mt-4 space-y-2 text-xs text-[#4B463E]">
          {item.duration && (
            <div className="flex items-center gap-2">
              <Clock3 size={14} className="shrink-0 text-[#B8860B]" aria-hidden />
              <dt className="sr-only">Duration</dt>
              <dd>{item.duration}</dd>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Home size={14} className="shrink-0 text-[#B8860B]" aria-hidden />
            <dt className="sr-only">Location</dt>
            <dd>{where}</dd>
          </div>
          {item.description?.trim() && (
            <div className="flex items-start gap-2 pt-1">
              <Camera size={14} className="mt-0.5 shrink-0 text-[#B8860B]" aria-hidden />
              <dt className="sr-only">What you take home</dt>
              <dd className="leading-relaxed">{item.description.trim()}</dd>
            </div>
          )}
        </dl>

        {features.length > 0 && (
          <ul className="mt-5 space-y-2 border-t border-[#1C1917]/10 pt-4 text-xs leading-relaxed text-[#3F3A33]">
            {features.map(({ feature }, index) => (
              <li key={index}>• {feature}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-4 border-t border-[#1C1917]/10 pt-5">
        <Link
          className="ed-button outline"
          to="/contact"
          search={{ session, package: item.name.trim() }}
        >
          Check availability <ArrowRight size={15} aria-hidden />
        </Link>
        <a
          className="ed-text-button"
          href={whatsappLink(waMessage.package(item.name.trim()))}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={15} aria-hidden /> WhatsApp
        </a>
      </div>
    </article>
  );
}
