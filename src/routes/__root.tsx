import {liveBackend,backendConfigured} from "@/lib/backend-mode";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AuthProvider } from "@/lib/use-auth";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";

function NotFoundComponent() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-8xl text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 text-xs font-semibold uppercase tracking-widest text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Return home
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  const [failedChunk, setFailedChunk] = useState(false);
  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    const message = error instanceof Error ? error.message : String(error);
    setFailedChunk(/failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload CSS|chunkloaderror|loading chunk .* failed/i.test(message));
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-3xl text-foreground">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {failedChunk ? "The website update could not load one of its files. Reload the website to get the latest version." : "We hit an unexpected issue loading this page."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => { if (failedChunk) { window.location.reload(); return; } void router.invalidate().then(reset).catch(() => window.location.reload()); }}
            className="rounded-md bg-primary px-5 py-2.5 text-xs font-semibold uppercase tracking-widest text-primary-foreground hover:bg-primary/90"
          >
            {failedChunk ? "Reload website" : "Try again"}
          </button>
          {!failedChunk && <button type="button" onClick={() => window.location.reload()} className="rounded-md border border-input bg-background px-5 py-2.5 text-xs font-semibold uppercase tracking-widest hover:bg-accent">Reload website</button>}
          <a
            href="/"
            className="rounded-md border border-input bg-background px-5 py-2.5 text-xs font-semibold uppercase tracking-widest hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Rajmoti Studio — Modern Photo Studio & Gifts in Jetpur, Gujarat" },
      { name: "description", content: "Wedding, maternity, newborn baby, family and portrait photography, cinematic reels and personalised photo gifts from our studio in Jetpur, Gujarat." },
      { name: "author", content: "Rajmoti Studio" },
      { property: "og:title", content: "Rajmoti Studio — Modern Photo Studio & Gifts in Jetpur, Gujarat" },
      { property: "og:description", content: "Wedding, maternity, newborn baby, family and portrait photography, cinematic reels and personalised photo gifts from our studio in Jetpur, Gujarat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Rajmoti Studio — Modern Photo Studio & Gifts in Jetpur, Gujarat" },
      { name: "twitter:description", content: "Wedding, maternity, newborn baby, family and portrait photography, cinematic reels and personalised photo gifts from our studio in Jetpur, Gujarat." },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><HeadContent /></head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    document.querySelectorAll("[data-search-shell]").forEach((tag) => tag.remove());
    if (!liveBackend || !backendConfigured) return;
    const sub = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        router.invalidate();
        if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      }
    });
    return () => sub.data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <HeadContent /><Outlet />
        <Toaster position="top-center" />
      </AuthProvider>
    </QueryClientProvider>
  );
}
