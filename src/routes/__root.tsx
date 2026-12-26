import { ReferralCapture } from "@/components/site/ReferralCapture";
import { getPathStates } from "@/lib/paths/paths.functions";
import { announcePathStates, applyPathStates, pathStatesDiffer } from "@/lib/paths/state";
import { PATH_BROWSER_REFRESH_SECONDS } from "@/lib/paths/registry";
import { HonestMoneyScripts } from "@/components/site/HonestMoneyScripts";
import { Toaster } from "@/components/ui/sonner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { PinApprovalPrompt } from "@/components/site/PinApprovalPrompt";
import { VisitCounter } from "@/components/site/VisitCounter";
import { FeedbackButton } from "@/components/qa/FeedbackButton";
import { InstalledAppHome } from "@/components/site/InstalledAppHome";
import { ErrorReporter, sendClientError } from "@/components/qa/ErrorReporter";
import { supabase } from "@/integrations/supabase/client";
import { CHUNK_RELOAD_KEY, chunkReloadDue, chunkReloading, markChunkReloading } from "@/lib/chunk-reload";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-mono text-7xl font-bold text-primary">404</h1>
        <h2 className="mt-4 font-display text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-action px-4 py-2 text-sm text-action-foreground transition-opacity hover:opacity-90 font-semibold"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  // A reload for a new version is already on its way: say so instead of "didn't load".
  const updating = chunkReloading();
  useEffect(() => {
    if (updating) return;
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    void sendClientError("error", error);
  }, [error, updating]);

  if (updating) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <p role="status" className="text-sm text-muted-foreground">Updating Seeds to the newest version…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-action px-4 py-2 text-sm text-action-foreground font-semibold"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-sm border border-input bg-background px-4 py-2 font-mono text-xs tracking-wider text-foreground uppercase transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Seeds — Non-Custodial Crypto Exchange" },
      {
        name: "description",
        content:
          "Seeds is an exchange-style crypto order book that never takes your keys. Trades settle directly between traders' own wallets. Part of the Honest Money Ecosystem.",
      },
      { name: "author", content: "Seeds" },
      { name: "theme-color", content: "#002419" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Seeds" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black" },
      { name: "google-site-verification", content: "pFhdpWiEXX18KJ4dzCnKh-Voe4lDc2sxRXEXz88JjYE" },
      { property: "og:site_name", content: "Seeds" },
      { property: "og:title", content: "Seeds — Non-Custodial Crypto Exchange" },
      {
        property: "og:description",
        content: "Seeds is an exchange-style crypto order book that never takes your keys. Trades settle directly between traders' own wallets.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600&display=swap",
      },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      // Installed phone app: opens full-screen like an app (no browser address bar).
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
    scripts: [
      {
        children:
          "try{if(localStorage.getItem('seeds-theme')==='light')document.documentElement.classList.remove('dark')}catch(e){}",
      },
    ],
  }),
  shellComponent: RootShell,
  // Launch paths: the owner's switches come with every page, so the forms show what the server will allow.
  loader: async () => {
    try { return { paths: await getPathStates() }; } catch { return { paths: null }; }
  },
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  // Browser only: the server's copy is refreshed before each request (src/start.ts) and a page
  // render must never write it. A failed load (null) keeps what the page already had.
  const loadedPaths = Route.useLoaderData()?.paths;
  if (typeof window !== "undefined" && loadedPaths) applyPathStates(loadedPaths);
  // After this render: components that draw from the switches are drawn again if a load changed them.
  useEffect(() => { announcePathStates(); });
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  // A page that stays open asks for the switches again on a timer and when the tab is looked at
  // again. When something changed, the routes reload so every form shows the new state.
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const states = await getPathStates();
        if (stopped || !pathStatesDiffer(states)) return;
        applyPathStates(states);
        announcePathStates();
        await router.invalidate();
      } catch { /* keep what the page has; the server decides every request anyway */ }
    };
    const timer = window.setInterval(() => void check(), PATH_BROWSER_REFRESH_SECONDS * 1_000);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [router]);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  // After a new version is published, an open tab can ask for page files that
  // no longer exist ("Importing a module script failed"). Reload once to pick up
  // the new version instead of leaving a broken page; never loop.
  useEffect(() => {
    const onPreloadError = (e: Event) => {
      try {
        const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
        if (!chunkReloadDue(last, Date.now())) return;
        sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        // Cancelling makes the missing file come back empty, so the page's loader
        // fails for a moment; mark the reload so that isn't shown or logged as a bug.
        markChunkReloading();
        e.preventDefault();
        window.location.reload();
      } catch { /* storage blocked: leave the page as is */ }
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => window.removeEventListener("vite:preloadError", onPreloadError);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex min-h-screen flex-col bg-background">
        <SiteHeader />
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <main className="flex-1">
          <Outlet />
        </main>
        <SiteFooter />
        {/* Seeds installed from a home-screen icon opens the phone model. */}
        <InstalledAppHome />
        <VisitCounter />
        {/* Seeds PIN approvals (members who chose PIN or both). */}
        <PinApprovalPrompt />
        {/* Invite codes for Admin → Affiliates. Rollback = delete this line. */}
        <ReferralCapture />
        <HonestMoneyScripts />
        {/* Prelaunch QA: testers/admins only, switch in Admin → Bugs. Rollback = delete this line. */}
        <FeedbackButton />
        {/* Seeds' own error log (Admin → Bugs → Errors); no outside service. Rollback = delete this line. */}
        <ErrorReporter />
        {/* Pop-up messages (errors and confirmations) site-wide; without this every toast is silent. */}
        <Toaster position="top-center" closeButton />
      </div>
    </QueryClientProvider>
  );
}
