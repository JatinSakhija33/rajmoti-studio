import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import pages from "@/lib/search-pages.json";
import { searchPageHead } from "@/lib/seo";
import { directionsLink } from "@/lib/site";
import { hasLanding, LandingPage, landingHead } from "@/components/landing-page";

import "@/features/editorial/portfolio-refresh.css";

export const Route = createFileRoute("/studio-services/$service")({
  loader: ({ params }) => {
    const service = pages.services.find((page) => page.slug === params.service);
    if (!service) throw notFound();
    return service;
  },
  head: ({ loaderData }) =>
    !loaderData ? {} : hasLanding(loaderData.path) ? landingHead(loaderData.path) : searchPageHead(loaderData),
  component: StudioServicePage,
});

function StudioServicePage() {
  const service = Route.useLoaderData();
  if (hasLanding(service.path))
    return (
      <div className="editorial">
        <SiteNav />
        <main className="ed-wrap pg-page">
          <LandingPage path={service.path} />
        </main>
        <SiteFooter />
      </div>
    );
  return <div className="editorial">
    <SiteNav />
    <main className="ed-wrap pg-page">
      <article>
        <header className="pg-intro"><div>
        <p className="ed-kicker">Rajmoti Studio · Jetpur, Gujarat</p>
        <h1>{service.heading}</h1>
        <p className="ed-copy">{service.description}</p>
        </div></header>
        <section className="pg-card photo-package-section">
          <h2>{service.question}</h2>
          <p className="ed-copy">{service.answer}</p>
        </section>
        <div className="pg-actions">
          <Link to="/contact" search={{ session: service.enquiry }} className="ed-button">{service.button}</Link>
          <a href={directionsLink()} className="ed-text-button"><MapPin size={16} /> Get directions</a>
        </div>
      </article>
    </main>
    <SiteFooter />
  </div>;
}
