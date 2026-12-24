import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import "@/features/editorial/portfolio-refresh.css";
import { photoByShortIdQuery } from "@/lib/queries";
import { publicImageTitle, variantUrl } from "@/lib/images";
import { waMessage, whatsappLink } from "@/lib/site";

export const Route = createFileRoute("/photo/$shortId")({
  head: () => ({
    meta: [
      { title: "Photograph | Rajmoti Studio" },
      { name: "description", content: "A photograph from the Rajmoti Studio portfolio — Jetpur, Gujarat." },
      { property: "og:title", content: "Photograph | Rajmoti Studio" },
      { property: "og:description", content: "A photograph from the Rajmoti Studio portfolio — Jetpur, Gujarat." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async ({ context, params }) => {
    const photo = await context.queryClient.ensureQueryData(photoByShortIdQuery(params.shortId));
    if (!photo) throw notFound();
  },
  component: PhotoPage,
});

function PhotoPage() {
  const { shortId } = Route.useParams();
  const { data: photo } = useSuspenseQuery(photoByShortIdQuery(shortId));
  if (!photo) return null;

  const category = (photo as any).categories?.name as string | undefined;
  const subcategory = (photo as any).subcategories?.name as string | undefined;
  const title = publicImageTitle(photo.title);
  const message = waMessage.photoDetailed({
    category,
    subcategory,
    title,
    photoUrl: typeof window !== "undefined" ? `${window.location.origin}/photo/${shortId}` : undefined,
  });

  return (
    <div className="editorial">
      <SiteNav />
      <main className="ed-wrap pg-page">
        <nav aria-label="Breadcrumb" className="pg-crumbs">
          <Link to="/portfolios">Portfolios</Link>
          {category && <span> / {category}</span>}
        </nav>
        <div className="pg-photo">
          <img
            src={variantUrl(photo as any, "large")}
            alt={publicImageTitle(photo.alt_text) || title || category || "Photograph by Rajmoti Studio"}
            width={photo.width ?? undefined}
            height={photo.height ?? undefined}
          />
          <div className="pg-card">
            <h1>{title || category || "Photograph"}</h1>
            {photo.description && <p>{photo.description}</p>}
            <p className="ed-kicker">{[category, subcategory, (photo as any).theme].filter(Boolean).join(" · ")}</p>
            <Link to="/contact" className="ed-button">Book a session</Link>
            <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer" className="ed-button outline">
              <MessageCircle size={16} aria-hidden /> Enquire on WhatsApp
            </a>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
