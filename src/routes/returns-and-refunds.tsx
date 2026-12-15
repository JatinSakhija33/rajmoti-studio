import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import searchPages from "@/lib/search-pages.json";
import { searchPageHead } from "@/lib/seo";
import { SITE, whatsappLink } from "@/lib/site";

const page = searchPages.pages.find((item) => item.path === "/returns-and-refunds")!;

export const Route = createFileRoute("/returns-and-refunds")({
  head: () => searchPageHead(page),
  component: ReturnsAndRefunds,
});

function ReturnsAndRefunds() {
  return (
    <div className="editorial min-h-dvh">
      <SiteNav />
      <main className="ed-wrap ed-section">
        <Link to="/gifts" className="ed-text-button">
          <ArrowLeft size={16} aria-hidden="true" /> Back to photo gifts
        </Link>
        <article className="mx-auto mt-8 max-w-2xl">
          <header className="mb-8">
            <p className="ed-kicker">Shop help</p>
            <h1>{page.heading}</h1>
            <p className="ed-copy max-w-none">{page.description}</p>
          </header>
          {page.sections?.map(({ heading, body }) => (
            <section key={heading} className="border-t border-[var(--ed-line)] py-6">
              <h2 className="!text-2xl">{heading}</h2>
              <p className="mt-3 text-[var(--ed-ink)]">{body}</p>
            </section>
          ))}
          <section className="mt-2 rounded-md border border-[var(--ed-line)] bg-[var(--ed-cream)] p-5 sm:p-7">
            <h2 className="!text-2xl">Contact the studio</h2>
            <div className="ed-actions mt-4">
              <a
                className="ed-button"
                href={whatsappLink("Hello Rajmoti Studio, I need help with a product return or refund.")}
              >
                <MessageCircle size={16} aria-hidden="true" /> Request help on WhatsApp
              </a>
              <Link className="ed-text-button" to="/contact">Studio location</Link>
            </div>
            <a className="mt-4 inline-block underline underline-offset-4" href={`mailto:${SITE.email}`}>
              {SITE.email}
            </a>
          </section>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
