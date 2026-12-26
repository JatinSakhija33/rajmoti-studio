import { createFileRoute } from "@tanstack/react-router";
import { LandingPage, landingHead } from "@/components/landing-page";

export const Route = createFileRoute("/portfolios/baby-shower")({
  head: () => landingHead("/portfolios/baby-shower"),
  component: () => <LandingPage path="/portfolios/baby-shower" />,
});
