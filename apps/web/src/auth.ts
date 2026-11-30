import type { DocketEntry } from "@sidebar/ui";

// Sign-in pieces for the website, written against injected functions so they can be tested.

const EXPIRED = "This link has expired. Open your docket from the extension again.";

// The extension opens https://sidebar-law.web.app/#pass=<token>. The token lives only in the fragment,
// which browsers never send to the server, and is removed from the address bar right away.
export async function consumePass(
  loc: { hash: string; pathname: string; search: string },
  replaceUrl: (url: string) => void,
  signInWithPass: (token: string) => Promise<void>,
): Promise<{ ok: true } | { ok: false; message: string | null }> {
  const token = new URLSearchParams(loc.hash.replace(/^#/, "")).get("pass");
  if (!token) return { ok: false, message: null };
  replaceUrl(`${loc.pathname}${loc.search}`);
  try {
    await signInWithPass(token);
    return { ok: true };
  } catch {
    return { ok: false, message: EXPIRED };
  }
}

export function linkGoogleMessage(error: unknown): string | null {
  const code = (error as { code?: string })?.code;
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return null;
  return "Could not sign in with Google. Try again.";
}

// A pass (custom token) sign-in is not marked anonymous, so check for an actual Google link.
export function hasGoogle(user: { isAnonymous?: boolean; providerData: { providerId: string }[] } | null): boolean {
  return user?.providerData.some((p) => p.providerId === "google.com") ?? false;
}

const SIGNED_IN = "Signed in with Google. ";
const plural = (n: number) => (n === 1 ? "1 saved bill" : `${n} saved bills`);

// The Google account already exists, so link failed. Read this browser's docket FIRST (we are still the
// temporary user, the only one who may read it), sign in to Google, then copy over bills it does not have.
type Moved = { ok: true; message: string } | { ok: false; message: string };
interface DocketMove {
  listTemp(): Promise<DocketEntry[]>;
  signIn(): Promise<string>;
  listGoogle(uid: string): Promise<DocketEntry[]>;
  copy(uid: string, entry: DocketEntry): Promise<void>;
}
/** A topic watch as createWatch takes it: the words, the place and where the words came from. */
export interface MovableWatch { keywords: string[]; where: "both" | "us" | "wi"; from: "typed" | "article" }

const WATCHES_NOT_MOVED = " Your topic watches could not be moved. Create them again on this account.";

// Topic watches follow the reader to the Google account too (decision W7): read here first, like the docket, then recreated
// under the new account with createWatch (which lists their matches again; dismissals are not carried).
export async function moveIntoGoogleAccount(deps: DocketMove & {
  listTempWatches?(): Promise<MovableWatch[]>;
  recreateWatch?(watch: MovableWatch): Promise<unknown>;
}): Promise<Moved> {
  const temp = await deps.listTempWatches?.().catch(() => null);
  const moved = await moveDocket(deps);
  if (!moved.ok || temp === undefined) return moved;
  if (temp === null) return { ok: true, message: moved.message + WATCHES_NOT_MOVED };
  if (temp.length === 0 || !deps.recreateWatch) return moved;
  const results = await Promise.allSettled(temp.map((w) => deps.recreateWatch!(w)));
  return results.every((r) => r.status === "fulfilled") ? moved : { ok: true, message: moved.message + WATCHES_NOT_MOVED };
}

async function moveDocket(deps: DocketMove): Promise<Moved> {
  const temp = await deps.listTemp().catch(() => null);
  let uid: string;
  try {
    uid = await deps.signIn();
  } catch {
    return { ok: false, message: "Could not sign in with Google. Try again." };
  }
  if (!temp) return { ok: true, message: `${SIGNED_IN}The bills saved in this browser could not be read, so none were copied.` };
  // If the Google docket cannot be read, copy everything anyway: the rules refuse to overwrite an existing entry.
  const have = await deps.listGoogle(uid).then((list) => new Set(list.map((e) => e.billId))).catch(() => null);
  const todo = have ? temp.filter((e) => !have.has(e.billId)) : temp;
  if (todo.length === 0) return { ok: true, message: `${SIGNED_IN}This is the docket saved with your Google account.` };
  const results = await Promise.allSettled(todo.map((e) => deps.copy(uid, e)));
  const copied = results.filter((r) => r.status === "fulfilled").length;
  if (!have) {
    return { ok: true, message: copied > 0
      ? `${SIGNED_IN}The bills saved in this browser were added to your Google docket where they were missing.`
      : `${SIGNED_IN}The docket saved with your Google account could not be read, so none of the bills from this browser were copied.` };
  }
  if (copied === 0) return { ok: true, message: `${SIGNED_IN}The ${plural(todo.length)} from this browser could not be copied.` };
  return {
    ok: true,
    message: copied === todo.length
      ? `${SIGNED_IN}${plural(copied)} from this browser came with you.`
      : `${SIGNED_IN}${copied} of ${plural(todo.length)} from this browser came with you. The others could not be copied.`,
  };
}
