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
  if (code === "auth/credential-already-in-use") return "That Google account already has a Sidebar docket. Your bills here are unchanged; nothing was lost.";
  return "Could not sign in with Google. Try again.";
}

// A pass (custom token) sign-in is not marked anonymous, so check for an actual Google link.
export function hasGoogle(user: { isAnonymous?: boolean; providerData: { providerId: string }[] } | null): boolean {
  return user?.providerData.some((p) => p.providerId === "google.com") ?? false;
}
