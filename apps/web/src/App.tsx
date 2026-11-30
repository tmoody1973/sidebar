import { useCallback, useEffect, useState } from "react";
import { Button } from "@heroui/react";
import { AppShell, BillPage, DeviceNote, DocketPage, LandingPage, LedgerPage, NotFoundPage, PlannedPage, type NavKey } from "@sidebar/ui";
import { matchRoute, WEB_NAV, type AppRoute } from "./routes";
import type { Services, WebUser } from "./services";

const SIGN_IN_FAILED = "Could not sign in. Check your connection and reload.";
const LEDGER_NOTE = "This list covers this website only. The Sidebar extension keeps its own privacy ledger; open it from the panel with View privacy ledger.";
const REPO_HREF = "https://github.com/tmoody1973/sidebar";
const billHref = (id: string) => `/bill/${id}`;

function Account({ user, onGoogle }: { user: WebUser | null; onGoogle: () => void }) {
  if (user?.hasGoogle) return <p className="text-xs text-[#475467]">Signed in as {user.email ?? "your Google account"}</p>;
  return (
    <Button variant="secondary" className="min-h-11 w-full" onPress={onGoogle}>
      Sign in with Google
    </Button>
  );
}

// The front door is the landing page: no app shell, and no sign-in until a signed-in page is opened.
export function App({ services, pathname }: { services: Services; pathname: string }) {
  const route = matchRoute(pathname);
  if (route.name === "landing") return <LandingPage appHref="/docket" installHref="#try" repoHref={REPO_HREF} ledgerHref="/ledger" />;
  return <Signed services={services} route={route} />;
}

function Signed({ services, route }: { services: Services; route: AppRoute }) {
  const [user, setUser] = useState<WebUser | null>(null);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Bumped after a Google sign-in finishes copying, so the docket list reloads for the new account.
  const [docketVersion, setDocketVersion] = useState(0);

  useEffect(() => services.watchUser(setUser), [services]);
  useEffect(() => {
    services
      .ready()
      .then((r) => {
        if (r.message) setMessage(r.message);
        setReady(true);
      })
      .catch((error: unknown) => {
        console.error("Sign-in failed", error);
        setMessage(SIGN_IN_FAILED);
      });
  }, [services]);

  const google = useCallback(async () => {
    const r = await services.signInWithGoogle();
    setMessage(r.message);
    if (r.docketChanged) setDocketVersion((v) => v + 1);
  }, [services]);

  const loadEntries = useCallback(() => services.loadEntries(), [services, docketVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const onLoaded = useCallback((record: Parameters<Services["markSeen"]>[0]) => void services.markSeen(record), [services]);

  const current: NavKey | null =
    route.name === "docket" || route.name === "bill" ? "docket" : route.name === "not-found" ? null : route.name;
  const note = route.name === "docket" ? <DeviceNote ledger={services.ledger} modelStatus={services.modelStatus} scope="website" /> : undefined;

  return (
    <AppShell current={current} items={WEB_NAV} note={note} account={<Account user={user} onGoogle={() => void google()} />} message={message}>
      {!ready ? (
        <p className="text-sm text-[#344054]">Signing in…</p>
      ) : route.name === "bill" ? (
        <BillPage billId={route.billId} lookupBill={services.lookupBill} summarize={services.summarize} cloud={services.cloud} onLoaded={onLoaded} docketHref="/docket" shareHref={`${location.origin}/bill/${route.billId}`} />
      ) : route.name === "ledger" ? (
        <LedgerPage ledger={services.ledger} note={LEDGER_NOTE} />
      ) : route.name === "watches" || route.name === "settings" ? (
        <PlannedPage page={route.name} docketHref="/docket" />
      ) : route.name === "not-found" ? (
        <NotFoundPage docketHref="/docket" />
      ) : (
        <DocketPage
          loadEntries={loadEntries}
          lookupBill={services.lookupBill}
          addBill={services.addBill}
          removeBill={services.removeBill}
          billHref={billHref}
        />
      )}
    </AppShell>
  );
}
