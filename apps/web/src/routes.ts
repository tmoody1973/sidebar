import { navItems } from "@sidebar/ui";

export type Route = { name: "docket" | "ledger" | "watches" | "settings" | "not-found" } | { name: "bill"; billId: string };

const PAGES: Record<string, Route> = {
  "/": { name: "docket" },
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

export const WEB_NAV = navItems({ docket: "/", watches: "/watches", ledger: "/ledger", settings: "/settings" });
