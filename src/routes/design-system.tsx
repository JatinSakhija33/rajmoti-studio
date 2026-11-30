import { createFileRoute } from "@tanstack/react-router";
import { DesignSystemShowcase } from "@/components/ui/design-system/DesignSystemShowcase";

export const Route = createFileRoute("/design-system")({
  head: () => ({
    meta: [
      { title: "Design System 2026 — Rajmoti Studio" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: DesignSystemShowcase,
});
