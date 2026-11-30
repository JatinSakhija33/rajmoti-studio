import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Sparkles, ArrowRight } from "lucide-react";
import { getPublishedStories } from "@/lib/shoot-stories";
import {
  categoryBySlugQuery,
  imagesByCategoryInfiniteQuery,
  lookupSlugRedirect,
  packagesQuery,
  taxonomyCountsQuery,
  testimonialsQuery,
} from "@/lib/queries";
import { PortfolioHero } from "@/components/portfolio-hero";
import { SubcategoryNav } from "@/components/subcategory-nav";
import { PortfolioGallery } from "@/components/portfolio-gallery";
import { SectionCta } from "@/components/section-cta";
import { ReelsCrossSell } from "@/components/reels/reels-cross-sell";
import { CategorySeoSections } from "@/components/category-seo-sections";
import { formatPrice, waMessage } from "@/lib/site";
import { variantUrl } from "@/lib/images";
import {
  absUrl,
  breadcrumbJsonLd,
  categorySeo,
  faqJsonLd,
  serviceJsonLd,
} from "@/lib/seo";

export const Route = createFileRoute("/portfolios/$category/")({
  head: ({ params, loaderData }: { params: { category: string }; loaderData?: any }) => {
    const name = loaderData?.name ?? "Portfolio";
    const seo = categorySeo(params.category, name, loaderData?.description);
    const title = loaderData?.seo_title || seo.title;
    const desc = loaderData?.seo_description || seo.description;
    const path = `/portfolios/${params.category}`;
    const image = loaderData?.cover_image_url || loaderData?.ogImage;
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { property: "og:url", content: absUrl(path) },
        { name: "twitter:card", content: "summary_large_image" },
        ...(image
          ? [
              { property: "og:image", content: image },
              { name: "twitter:image", content: image },
            ]
          : []),
      ],
      links: [{ rel: "canonical", href: absUrl(path) }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Portfolios", path: "/portfolios" },
              { name: name, path },
            ]),
          ),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify(serviceJsonLd({ name: seo.h1, description: desc, path })),
        },
        ...(seo.faqs.length > 0
          ? [
              {
                type: "application/ld+json",
                children: JSON.stringify(faqJsonLd(seo.faqs)),
              },
            ]
          : []),
      ],
    };
  },
  loader: async ({ context, params }) => {
    const cat = await context.queryClient.ensureQueryData(categoryBySlugQuery(params.category));
    if (!cat) {
      const aliases: Record<string, string> = {
        weddings: "wedding",
        babies: "baby",
        families: "family",
        maternities: "maternity",
      };
      const aliased = aliases[params.category.toLowerCase()];
      if (aliased) {
        throw redirect({ to: "/portfolios/$category", params: { category: aliased } });
      }
      // The slug may have been renamed in the CMS — follow the recorded redirect.
      const next = await lookupSlugRedirect("category", params.category);
      if (next) throw redirect({ to: "/portfolios/$category", params: { category: next } });
      throw notFound();
    }
    const [images] = await Promise.all([
      context.queryClient.ensureInfiniteQueryData(imagesByCategoryInfiniteQuery(cat.id)),
      context.queryClient.ensureQueryData(packagesQuery),
      context.queryClient.ensureQueryData(testimonialsQuery),
      context.queryClient.ensureQueryData(taxonomyCountsQuery),
    ]);
    // A real photograph from this category makes the WhatsApp/social preview useful.
    const first = (images as any)?.pages?.[0]?.[0];
    const ogImage = first ? variantUrl(first, "large") : null;
    return { ...cat, ogImage };
  },

  component: CategoryRoute,
});

/** Remount per category so a new heading is never shown over the old gallery. */
function CategoryRoute() {
  const { category } = Route.useParams();
  return <CategoryPage key={category} />;
}

function CategoryPage() {
  const params = Route.useParams();
  const cat = Route.useLoaderData();
  const { data: allPackages } = useSuspenseQuery(packagesQuery);
  const { data: testimonials } = useSuspenseQuery(testimonialsQuery);
  const { data: counts } = useSuspenseQuery(taxonomyCountsQuery);
  const [shown, setShown] = useState(0);

  const packages = useMemo(
    () => allPackages.filter((p: any) => p.categories?.slug === params.category).slice(0, 3),
    [allPackages, params.category],
  );
  const testimonial = testimonials[0];

  const subs = (cat.subcategories ?? [])
    .filter((s: any) => !s.hidden && !s.archived_at)
    .sort((a: any, b: any) => a.display_order - b.display_order);

  const categoryStories = useMemo(
    () => getPublishedStories({ category: params.category }),
    [params.category],
  );

  const total = counts.byCategory[cat.id] ?? shown;
  const seo = categorySeo(params.category, cat.name, cat.description);

  return (
    <div>
      <PortfolioHero
        eyebrow="Portfolio"
        title={seo.h1}
        description={seo.intro}
        coverUrl={cat.cover_image_url}

        meta={total ? `${total} photographs${subs.length ? ` · ${subs.length} session types` : ""}` : undefined}
        crumbs={[{ label: "Portfolios", to: "/portfolios" }, { label: cat.name }]}
        whatsappMessage={waMessage.category(cat.name)}
      />

      <div className="container-page py-10 md:py-14">
        <SubcategoryNav
          categorySlug={params.category}
          subs={subs}
          active={null}
          counts={counts.bySubcategory}
        />

        {categoryStories.length > 0 && (
          <div className="mt-8 p-6 rounded-2xl bg-[#FAF8F5] border border-amber-900/10 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-xs">
            <div className="flex items-center gap-4">
              <img
                src={categoryStories[0].cover_image.url}
                alt={categoryStories[0].title}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-amber-900/10 shadow-xs"
              />
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs text-amber-800 font-medium uppercase tracking-wider mb-1">
                  <Sparkles className="size-3 text-amber-700" /> Featured Shoot Story
                </div>
                <h3 className="font-display text-lg sm:text-xl font-medium text-zinc-900">
                  {categoryStories[0].title}
                </h3>
                <p className="text-xs text-zinc-600 line-clamp-1 max-w-xl">
                  {categoryStories[0].subtitle}
                </p>
              </div>
            </div>
            <Link
              to="/stories"
              search={{ story: categoryStories[0].slug, category: params.category }}
              className="self-start sm:self-auto px-5 py-2.5 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-gold hover:text-onyx transition-colors inline-flex items-center gap-2"
            >
              Explore Story <ArrowRight className="size-3.5" />
            </Link>
          </div>
        )}

        <div className="pt-10 md:pt-14">
          <PortfolioGallery
            categoryId={cat.id}
            contextName={cat.name}
            categoryName={cat.name}
            whatsappMessage={waMessage.category(cat.name)}
            onCount={setShown}
          />
        </div>

        {testimonial && (
          <figure className="mt-24 max-w-3xl mx-auto text-center border-t border-onyx/10 pt-16">
            <blockquote className="font-display text-2xl md:text-3xl italic leading-relaxed">
              “{testimonial.content}”
            </blockquote>
            <figcaption className="eyebrow text-muted-foreground mt-5">
              {testimonial.author}
              {testimonial.role ? ` — ${testimonial.role}` : ""}
            </figcaption>
          </figure>
        )}

        {packages.length > 0 && (
          <section className="mt-24">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-onyx/10 pb-4 mb-8">
              <div>
                <p className="eyebrow text-gold mb-2">Pricing</p>
                <h2 className="font-display text-3xl">{cat.name} collections</h2>
              </div>
              <Link to="/packages" className="eyebrow text-muted-foreground hover:text-gold transition-colors">
                All collections →
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {packages.map((p: any) => (
                <article key={p.id} className="border border-onyx/12 p-8 flex flex-col hover:border-gold/60 transition-colors">
                  <h3 className="font-display text-2xl mb-2">{p.name}</h3>
                  {p.description && <p className="text-sm text-muted-foreground mb-6">{p.description}</p>}
                  <p className="font-display text-3xl mb-6 mt-auto">{formatPrice(p.price)}</p>
                  <Link
                    to="/book"
                    className="eyebrow px-5 py-2.5 bg-onyx text-cream text-center hover:bg-gold hover:text-onyx transition-colors"
                  >
                    Book this
                  </Link>
                </article>
              ))}
            </div>
          </section>
        )}

        <CategorySeoSections seo={seo} />

        {/* Photography to E-Commerce Physical Keepsakes Bridge */}
        <section className="mt-20 p-8 rounded-3xl bg-[#FAF7F1] border border-stone-200">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="eyebrow text-gold mb-1">Tangible Keepsakes & Prints</p>
              <h2 className="font-display text-2xl sm:text-3xl">Turn Your {cat.name} into Heirlooms</h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                Complement your session with handcrafted wall frames, lay-flat albums, and living room displays.
              </p>
            </div>
            <Link
              to="/products"
              className="text-xs font-semibold text-amber-900 hover:text-stone-950 flex items-center gap-1 shrink-0"
            >
              <span>Explore Products</span> →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Link
              to="/products/frames"
              className="p-4 bg-white rounded-2xl border border-stone-200 hover:border-amber-800 transition-all flex flex-col justify-between"
            >
              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-stone-100 mb-3">
                <img
                  src="/products/frame-sample-wedding.jpg"
                  alt="Handcrafted Frames"
                  className="size-full object-cover"
                />
              </div>
              <h4 className="font-display font-bold text-sm">Archival Wall Frames</h4>
              <p className="text-xs text-stone-500 mt-1">Natural Teak & Charcoal matte borders (8×12 to 20×30 in)</p>
              <span className="text-xs font-bold text-amber-900 mt-3 block">From ₹450 →</span>
            </Link>

            <Link
              to="/products/magazines"
              className="p-4 bg-white rounded-2xl border border-stone-200 hover:border-amber-800 transition-all flex flex-col justify-between"
            >
              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-stone-100 mb-3">
                <img
                  src="/products/magazine-cover.jpg"
                  alt="Editorial Photobooks"
                  className="size-full object-cover"
                />
              </div>
              <h4 className="font-display font-bold text-sm">Lay-Flat Keepsake Magazines</h4>
              <p className="text-xs text-stone-500 mt-1">16–20 page editorial spreads on heavy velvet matte paper</p>
              <span className="text-xs font-bold text-amber-900 mt-3 block">From ₹1,299 →</span>
            </Link>

            <Link
              to="/products/acrylic"
              className="p-4 bg-white rounded-2xl border border-stone-200 hover:border-amber-800 transition-all flex flex-col justify-between"
            >
              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-stone-100 mb-3">
                <img
                  src="/products/frame-sample-anniversary.jpg"
                  alt="Cast Acrylic Blocks"
                  className="size-full object-cover"
                />
              </div>
              <h4 className="font-display font-bold text-sm">Cast Optical Acrylic Blocks</h4>
              <p className="text-xs text-stone-500 mt-1">Beveled edge floating standoff prints with crystal clarity</p>
              <span className="text-xs font-bold text-amber-900 mt-3 block">From ₹699 →</span>
            </Link>
          </div>
        </section>

        <ReelsCrossSell categoryId={cat.id} categoryName={cat.name} />




        <SectionCta
          title={`Planning a ${cat.name.toLowerCase().replace(" photography", "").replace(" portraits", "")} session?`}
          copy="Tell us your dates and we'll share availability, pricing and what to expect — usually within a few hours."
          whatsappMessage={waMessage.category(cat.name)}
          enquireLabel="Check availability"
        />
      </div>
    </div>
  );
}
