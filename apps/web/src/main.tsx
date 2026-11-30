import "@sidebar/ui/styles.css";
import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GoogleAuthProvider, linkWithPopup, onAuthStateChanged, signInWithCredential, type User } from "firebase/auth";
import { cloudReason, getModelStatus, summarizeOfficial, summarizeOfficialHybrid } from "@sidebar/ai";
import type { BillRecord } from "@sidebar/core";
import { BillPage, copyEntry, DocketPage, LedgerPage, listDocket, localStorageAiMode, localStorageConsent, markSeen, type CloudOption } from "@sidebar/ui";
import { consumePass, hasGoogle, linkGoogleMessage, moveIntoGoogleAccount } from "./auth";
import { auth, db, ensureSignedIn, ledger, lookupBill, signInWithPass } from "./firebase";

const path = location.pathname;
const billMatch = /^\/bill\/([a-z0-9-]+)$/.exec(path);

// Hybrid step: on browsers without Gemini Nano (or summaries too long for it), the public official summary
// may go to the cloud after the reader's consent. App Check (reCAPTCHA Enterprise) is set up in ./firebase.
const cloud: CloudOption = {
  reason: async (textLength) => cloudReason({ textLength, modelStatus: await getModelStatus() }),
  hybrid: summarizeOfficialHybrid,
  consent: localStorageConsent(),
  aiMode: localStorageAiMode(),
};

function Nav({ user, message, onGoogle }: { user: User | null; message: string | null; onGoogle: () => void }) {
  const link = (href: string, label: string) => (
    <a href={href} aria-current={path === href ? "page" : undefined} className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[#344054] aria-[current=page]:bg-[#E3ECFF] aria-[current=page]:text-[#163BA6]">
      {label}
    </a>
  );
  return (
    <header className="border-b border-[#E4E7EC] bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-6 py-3">
        <span className="mr-4 text-xl font-semibold">Sidebar</span>
        {link("/", "Docket")}
        {link("/ledger", "Privacy ledger")}
        <span className="ml-auto flex items-center gap-3 text-sm text-[#475467]">
          {hasGoogle(user) ? `Signed in as ${user?.email ?? "your Google account"}` : (
            <button type="button" onClick={onGoogle} className="min-h-11 rounded-lg bg-[#1F4FD8] px-4 font-semibold text-white">Sign in with Google</button>
          )}
        </span>
      </div>
      {message && <p role="status" className="mx-auto max-w-5xl px-6 pb-3 text-sm text-[#344054]">{message}</p>}
      <p className="mx-auto max-w-5xl px-6 pb-3 text-xs text-[#475467]">In Google Chrome with the Sidebar extension, these pages also open inside the extension, where summaries are written on your device whenever they fit. Anything sent to the cloud is asked first and listed in the privacy ledger.</p>
    </header>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    (async () => {
      const pass = await consumePass(location, (url) => history.replaceState(null, "", url), signInWithPass);
      if (!pass.ok && pass.message) setMessage(pass.message);
      await ensureSignedIn();
      setReady(true);
    })().catch((error: unknown) => {
      console.error("Sign-in failed", error);
      setMessage("Could not sign in. Check your connection and reload.");
    });
  }, []);

  // Bumped after a Google sign-in finishes copying, so the docket list reloads for the new account.
  const [docketVersion, setDocketVersion] = useState(0);

  // Google is already attached to another Sidebar account: sign in to it and bring this browser's bills along.
  const signInToExistingGoogle = async (error: unknown) => {
    const credential = GoogleAuthProvider.credentialFromError(error as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]);
    const result = await moveIntoGoogleAccount({
      listTemp: async () => listDocket(db, await ensureSignedIn(), ledger),
      signIn: async () => {
        if (!credential) throw new Error("No Google credential in the error");
        await ledger.append({ task: "Sign in with Google", where: "account", door: "none", sent: "Google sign-in request (existing account)" });
        return (await signInWithCredential(auth, credential)).user.uid;
      },
      listGoogle: (uid) => listDocket(db, uid, ledger),
      copy: (uid, entry) => copyEntry(db, uid, entry, ledger),
    });
    setMessage(result.message);
    if (result.ok) setDocketVersion((v) => v + 1);
  };

  const google = async () => {
    if (!auth.currentUser) return;
    try {
      await ledger.append({ task: "Sign in with Google", where: "account", door: "none", sent: "Google sign-in request" });
      await linkWithPopup(auth.currentUser, new GoogleAuthProvider());
      setMessage("Signed in with Google. Your docket now follows your Google account.");
    } catch (error) {
      if ((error as { code?: string })?.code === "auth/credential-already-in-use") await signInToExistingGoogle(error);
      else setMessage(linkGoogleMessage(error));
    }
  };

  // A new key per account and per finished copy makes DocketPage reload its list.
  const docketKey = `${user?.uid ?? ""}:${docketVersion}`;
  const loadEntries = useCallback(async () => listDocket(db, await ensureSignedIn(), ledger), [docketKey]);
  const onLoaded = useCallback(async (record: BillRecord) => {
    try {
      await markSeen(db, await ensureSignedIn(), record);
    } catch {
      // Not in the docket.
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#101828]">
      <Nav user={user} message={message} onGoogle={() => void google()} />
      {!ready ? (
        <p className="mx-auto max-w-5xl px-6 py-8 text-sm text-[#344054]">Signing in…</p>
      ) : billMatch ? (
        <BillPage billId={billMatch[1]!} lookupBill={lookupBill} summarize={summarizeOfficial} cloud={cloud} onLoaded={onLoaded} docketHref="/" />
      ) : path === "/ledger" ? (
        <LedgerPage ledger={ledger} note="Activity from the Chrome extension is shown inside the extension." />
      ) : (
        <DocketPage loadEntries={loadEntries} lookupBill={lookupBill} billHref={(id) => `/bill/${id}`} />
      )}
    </div>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Root element missing");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
