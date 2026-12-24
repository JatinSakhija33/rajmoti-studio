import { Outlet, createFileRoute } from "@tanstack/react-router";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { WhatsAppFloat } from "@/components/whatsapp-float";
import { MobileCtaBar } from "@/components/mobile-cta-bar";

export const Route = createFileRoute("/portfolios")({
  component: () => (
    <div className="editorial min-h-dvh">
      <SiteNav />
      <main className="ed-wrap pg-page">
        <Outlet />
      </main>
      <SiteFooter />
      <WhatsAppFloat />
      <MobileCtaBar />
    </div>
  ),
});
