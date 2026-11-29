// App Check tokens for the Chrome extension (spec: App Check paragraph; hybrid plan Task 3).
// Google enforces App Check on Firebase AI Logic, and reCAPTCHA cannot load in an extension page (MV3 forbids
// remote scripts), so signed-in extension users get a short-lived token from here via a CustomProvider.
// ponytail: anyone can create an anonymous account, so the real ceiling is the per-instance daily cap and the
// Gemini API quota; per-account limits only stop one account from hoarding tokens.

import { HttpsError } from "firebase-functions/https";

const TTL_MS = 3_600_000;

export interface AppCheckDeps {
  /** The extension's Firebase app ID, from config. Never taken from the caller. */
  appId: string;
  createToken(appId: string, options: { ttlMillis: number }): Promise<{ token: string; ttlMillis: number }>;
  allow(uid: string): boolean;
  now(): number;
}

export async function issueAppCheckTokenHandler(uid: string | undefined, d: AppCheckDeps): Promise<{ token: string; expireTimeMillis: number }> {
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  if (!d.allow(uid)) throw new HttpsError("resource-exhausted", "Cloud summaries are paused for this account today.");
  const t = await d.createToken(d.appId, { ttlMillis: TTL_MS });
  return { token: t.token, expireTimeMillis: d.now() + t.ttlMillis };
}
