import { createFileRoute } from "@tanstack/react-router";
import { LandingPage, landingHead } from "@/components/landing-page";

export const Route = createFileRoute("/portfolios/pre-wedding")({
  head: () => landingHead("/portfolios/pre-wedding"),
  component: () => <LandingPage path="/portfolios/pre-wedding" />,
});
