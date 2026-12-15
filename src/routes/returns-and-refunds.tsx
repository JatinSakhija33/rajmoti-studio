import { createFileRoute, Link } from "@tanstack/react-router";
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
    <>
      <SiteNav />
      <main className="container-page py-12 pb-24 sm:py-16">
        <article className="mx-auto max-w-2xl space-y-8">
          <header className="space-y-3">
            <h1 className="font-display text-4xl sm:text-5xl">{page.heading}</h1>
            <p className="text-muted-foreground">{page.description}</p>
          </header>
          {page.sections?.map(({ heading, body }) => (
            <section key={heading} className="space-y-2">
              <h2 className="font-display text-2xl">{heading}</h2>
              <p className="leading-relaxed text-muted-foreground">{body}</p>
            </section>
          ))}
          <section className="space-y-3 border-t border-border pt-6">
            <h2 className="font-display text-2xl">Contact the studio</h2>
            <div className="flex flex-wrap gap-x-5 gap-y-3">
              <a className="underline underline-offset-4" href={whatsappLink(
                "Hello Rajmoti Studio, I need help with a product return or refund.",
              )}>
                Request help on WhatsApp
              </a>
              <a className="underline underline-offset-4" href={`mailto:${SITE.email}`}>
                {SITE.email}
              </a>
              <Link className="underline underline-offset-4" to="/contact">
                Studio location
              </Link>
            </div>
          </section>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
