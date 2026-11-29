import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/book")({
  validateSearch: (s: Record<string, unknown>) => ({
    service: typeof s.service === "string" ? s.service.slice(0, 120) : undefined,
    package: typeof s.package === "string" ? s.package.slice(0, 160) : undefined,
  }),
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/contact", search: { session: search.service, package: search.package, booking: true } });
  },
});
