import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMemo } from "react";
import { GuestSelfieFinder } from "@/components/guest-finder/guest-selfie-finder";
import { loadPhotoFinderState } from "@/lib/photo-finder/storage";
import { Camera, Calendar, ArrowLeft, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/find/$slug")({
  head: () => ({ meta: [{ title: "Find Your Event Photos — Rajmoti Studio" }] }),
  component: GuestEventFinderPage,
});

function GuestEventFinderPage() {
  const { slug } = useParams({ from: "/find/$slug" });
  const repoState = useMemo(() => loadPhotoFinderState(), []);

  const event = useMemo(() => {
    return repoState.galleries.find((g) => g.slug === slug || g.short_code.toLowerCase() === slug.toLowerCase()) ?? null;
  }, [repoState, slug]);

  if (!event) {
    return (
      <div className="min-h-dvh grid place-items-center p-6 text-center bg-background">
        <div className="max-w-md space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-muted text-muted-foreground grid place-items-center mx-auto">
            <Camera className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-serif font-medium">Event Gallery Not Found</h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            The event code <span className="font-mono font-semibold text-foreground">"{slug}"</span> could not be found or may have expired per the studio's data retention policy.
          </p>
          <div className="pt-2">
            <Link
              to="/"
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Rajmoti Studio</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-neutral-50/50 dark:bg-neutral-950 flex flex-col justify-between">
      {/* Event Header Brand Bar */}
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-40 px-4 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="font-serif font-bold text-base tracking-tight text-foreground">
              Rajmoti Studio
            </span>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-sans">
              • Jetpur 1982
            </span>
          </Link>

          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            DPDP 2023 Verified
          </span>
        </div>
      </header>

      {/* Main Guest Selfie Flow */}
      <main className="flex-1">
        <GuestSelfieFinder event={event} />
      </main>

      {/* Footer */}
      <footer className="border-t py-4 text-center text-[11px] text-muted-foreground">
        <span>© {new Date().getFullYear()} Rajmoti Studio • Secure Event Photo Discovery</span>
      </footer>
    </div>
  );
}
