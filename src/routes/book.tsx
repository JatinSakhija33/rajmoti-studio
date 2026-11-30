import { createFileRoute } from "@tanstack/react-router";
import { ContactExperience } from "@/routes/contact";
import { canonicalFor, serviceJsonLd } from "@/lib/seo";

const description = "Request a baby, maternity, family or wedding photography session with Rajmoti Studio in Jetpur. Choose a preferred date and send an enquiry by WhatsApp. We confirm availability personally.";

export const Route = createFileRoute("/book")({
  validateSearch: (s: Record<string, unknown>) => ({
    service: typeof s.service === "string" ? s.service : undefined,
    package: typeof s.package === "string" ? s.package : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Book a Photography Session in Jetpur | Rajmoti Studio" },
      { name: "description", content: description },
      canonicalFor("/book").ogUrl,
    ],
    links: canonicalFor("/book").links,
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify(serviceJsonLd({
        name: "Photography Session Enquiry",
        path: "/book",
        description,
      })),
    }],
  }),
  component: BookSession,
});

function BookSession() {
  const search = Route.useSearch();
  return <ContactExperience key={search.service + ":" + search.package}
    search={{ session: search.service, package: search.package }} booking />;
}
