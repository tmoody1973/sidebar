// Fetches an App Check token for the extension's CustomProvider. A plain request, not httpsCallable: once App
// Check is on, the callable client asks App Check for a token first, which would call this again (a loop).

export const TOKEN_URL = "https://us-central1-gen-lang-client-0217307669.cloudfunctions.net/issueAppCheckToken";

export async function fetchAppCheckToken(
  getIdToken: () => Promise<string>,
  fetchFn: typeof fetch = fetch,
  log: () => Promise<void> = async () => {},
): Promise<{ token: string; expireTimeMillis: number }> {
  const idToken = await getIdToken();
  await log(); // rule 5: the ledger row is written before the request leaves
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ data: {} }),
  });
  if (!res.ok) throw new Error(`App Check token unavailable (${res.status})`);
  const { result } = (await res.json()) as { result: { token: string; expireTimeMillis: number } };
  return { token: result.token, expireTimeMillis: result.expireTimeMillis };
}
