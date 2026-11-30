import { navItems } from "@sidebar/ui";

export type AppRoute = { name: "docket" | "ledger" | "watches" | "settings" | "not-found" } | { name: "bill"; billId: string };
export type Route = { name: "landing" } | { name: "setup" } | AppRoute;

const PAGES: Record<string, Route> = {
  "/": { name: "landing" },
  "/setup": { name: "setup" },
  "/docket": { name: "docket" },
  "/ledger": { name: "ledger" },
  "/watches": { name: "watches" },
  "/settings": { name: "settings" },
};

// Plain links and full page loads (Hosting rewrites every path to index.html), so this is the whole router.
export function matchRoute(pathname: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  const bill = /^\/bill\/([a-z0-9-]+)$/.exec(path);
  if (bill) return { name: "bill", billId: bill[1]! };
  return PAGES[path] ?? { name: "not-found" };
}

export const WEB_NAV = navItems({ docket: "/docket", watches: "/watches", ledger: "/ledger", settings: "/settings" });

// The extension opens the site as "/#pass=<token>" to sign the reader in. The front door is the landing page now,
// so a pass sent to "/" moves to /docket (fragment kept) before the app reads it.
export function entryPath(pathname: string, hash: string): string {
  return pathname === "/" && new URLSearchParams(hash.replace(/^#/, "")).has("pass") ? "/docket" : pathname;
}
