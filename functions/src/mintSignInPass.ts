// A one-hour sign-in pass so the website can sign in as the same account as the extension.

import { HttpsError } from "firebase-functions/https";

export async function mintSignInPassHandler(uid: string | undefined, createCustomToken: (uid: string) => Promise<string>): Promise<{ token: string }> {
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  return { token: await createCustomToken(uid) };
}
