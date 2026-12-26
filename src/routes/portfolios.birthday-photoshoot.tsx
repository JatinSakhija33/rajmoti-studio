import { createFileRoute } from "@tanstack/react-router";
import { LandingPage, landingHead } from "@/components/landing-page";

export const Route = createFileRoute("/portfolios/birthday-photoshoot")({
  head: () => landingHead("/portfolios/birthday-photoshoot"),
  component: () => <LandingPage path="/portfolios/birthday-photoshoot" />,
});
