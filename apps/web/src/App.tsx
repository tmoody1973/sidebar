import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@heroui/react";
import { AppShell, applyLedgerRetention, BillPage, DeviceNote, DocketPage, LandingPage, LedgerPage, NotFoundPage, OnboardingPage, SettingsPage, WatchesPage, type ModelSetupDeps, type NavKey } from "@sidebar/ui";
import { MEMBERS_US } from "@sidebar/core";
import { matchRoute, WEB_NAV, type AppRoute } from "./routes";
import type { Services, WebUser } from "./services";

const SIGN_IN_FAILED = "Could not sign in. Check your connection and reload.";
const LEDGER_NOTE = "This list covers this website only. The Sidebar extension keeps its own privacy ledger; open it from the panel with View privacy ledger.";
const REPO_HREF = "https://github.com/tmoody1973/sidebar";
const billHref = (id: string) => `/bill/${id}`;
const DELETED_MESSAGE = "Everything was deleted.";
// The Chrome Web Store listing, once there is one (decision D7a). Until then Onboarding points to the README's judge setup.
const EXTENSION_INSTALL_URL: string | null = null;
// The install page's steps: the packaged extension served by this site, and the README's setup steps for building it.
const INSTALL = {
  downloadUrl: "https://sidebar-law.web.app/download/sidebar-extension-0.1.0.zip",
  sourceUrl: "https://github.com/tmoody1973/sidebar#setup-for-judges",
} as const;

function Account({ user, onGoogle, onSignOut }: { user: WebUser | null; onGoogle: () => void; onSignOut: () => void }) {
  if (user?.hasGoogle) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-xs text-[#475467]">Signed in as {user.email ?? "your Google account"}</p>
        <Button variant="secondary" className="min-h-11 w-full" onPress={onSignOut}>
          Sign out
        </Button>
      </div>
    );
  }
  return (
    <Button variant="secondary" className="min-h-11 w-full" onPress={onGoogle}>
      Sign in with Google
    </Button>
  );
}

// The front door is the landing page: no app shell, and no sign-in until a signed-in page is opened.
export function App({ services, pathname }: { services: Services; pathname: string }) {
  const route = matchRoute(pathname);
  useEffect(() => void applyLedgerRetention(services.settings, services.ledger), [services]);
  const model = useMemo(() => ({ getStatus: services.modelStatus, prepare: services.prepareModel }), [services]);
  if (route.name === "landing") return <LandingPage appHref="/docket" installHref="/setup" repoHref={REPO_HREF} ledgerHref="/ledger" />;
  if (route.name === "setup") return <OnboardingPage settings={services.settings} scope="website" model={model} docketHref="/docket" installUrl={EXTENSION_INSTALL_URL} install={INSTALL} />;
  return <Signed services={services} route={route} model={model} />;
}


function Signed({ services, route, model }: { services: Services; route: AppRoute; model: ModelSetupDeps }) {
  const [user, setUser] = useState<WebUser | null>(null);
  const [ready, setReady] = useState(false);
  // "Delete everything" ends on /docket?deleted=1, which says so once.
  const [message, setMessage] = useState<string | null>(() => (new URLSearchParams(location.search).has("deleted") ? DELETED_MESSAGE : null));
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

  const signOut = useCallback(async () => {
    const r = await services.signOut();
    setMessage(r.message);
    if (r.docketChanged) setDocketVersion((v) => v + 1);
  }, [services]);

  const loadEntries = useCallback(() => services.loadEntries(), [services, docketVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const onLoaded = useCallback((record: Parameters<Services["markSeen"]>[0]) => void services.markSeen(record), [services]);

  const current: NavKey | null =
    route.name === "docket" || route.name === "bill" ? "docket" : route.name === "not-found" ? null : route.name;
  const note = route.name === "docket" ? <DeviceNote ledger={services.ledger} modelStatus={services.modelStatus} scope="website" /> : undefined;

  return (
    <AppShell current={current} items={WEB_NAV} extensionHref="/setup" note={note} account={<Account user={user} onGoogle={() => void google()} onSignOut={() => void signOut()} />} message={message}>
      {!ready ? (
        <p className="text-sm text-[#344054]">Signing in…</p>
      ) : route.name === "bill" ? (
        <BillPage billId={route.billId} lookupBill={services.lookupBill} summarize={services.summarize} cloud={services.cloud} onLoaded={onLoaded} docketHref="/docket" shareOrigin={location.origin} />
      ) : route.name === "ledger" ? (
        <LedgerPage ledger={services.ledger} note={LEDGER_NOTE} />
      ) : route.name === "settings" ? (
        <SettingsPage
          settings={services.settings}
          scope="website"
          model={model}
          ledger={services.ledger}
          account={{
            user,
            signInWithGoogle: () => void google(),
            signOut: () => void signOut(),
            openOnTheWeb: null,
            exportData: services.exportData,
            deleteEverything: services.deleteEverything,
            onDeleted: () => location.assign("/docket?deleted=1"),
          }}
        />
      ) : route.name === "watches" ? (
        <WatchesPage
          loadWatches={services.loadWatches}
          createWatch={services.createWatch}
          setPaused={services.setPaused}
          dismiss={services.dismiss}
          deleteWatch={services.deleteWatch}
          lookupBill={services.lookupBill}
          savedIds={services.savedIds}
          addBill={services.addBill}
          billHref={billHref}
          members={MEMBERS_US}
        />
      ) : route.name === "not-found" ? (
        <NotFoundPage docketHref="/docket" />
      ) : (
        <DocketPage
          loadEntries={loadEntries}
          lookupBill={services.lookupBill}
          addBill={services.addBill}
          removeBill={services.removeBill}
          billHref={billHref}
          extensionHref="/setup"
        />
      )}
    </AppShell>
  );
}
