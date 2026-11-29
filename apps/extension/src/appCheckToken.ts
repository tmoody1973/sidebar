// Fetches an App Check token for the extension's CustomProvider. A plain request, not httpsCallable: once App
// Check is on, the callable client asks App Check for a token first, which would call this again (a loop).

export const TOKEN_URL = "https://us-central1-gen-lang-client-0217307669.cloudfunctions.net/issueAppCheckToken";

// App Check keeps one pending provider call and makes every later request wait on it, so a request that never
// answers would block all lookups. Each request here has a deadline that covers the response body too.
const DEADLINE_MS = 10_000;

export async function fetchAppCheckToken(
  getIdToken: () => Promise<string>,
  fetchFn: typeof fetch = fetch,
  log: () => Promise<void> = async () => {},
  deadlineMs = DEADLINE_MS,
): Promise<{ token: string; expireTimeMillis: number }> {
  const idToken = await getIdToken();
  await log(); // rule 5: the ledger row is written before the request leaves
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ data: {} }),
    signal: AbortSignal.timeout(deadlineMs),
  });
  if (!res.ok) throw new Error(`App Check token unavailable (${res.status})`);
  const { result } = (await res.json()) as { result: { token: string; expireTimeMillis: number } };
  return { token: result.token, expireTimeMillis: result.expireTimeMillis };
}

// The sign-in token our App Check provider sends. Not user.getIdToken(): when that token has expired, Auth
// refreshes it and first asks App Check for a header, while App Check is waiting on this provider. Each waits
// for the other until Auth's 30 s network timeout, and the lookup then leaves with no proof (a 401). Measured
// 2026-11-29: two 30 s stalls per read after an idle hour; this direct refresh took 57 ms.
// No user yet: fail at once, so the sign-up can go ahead and the next request gets a real App Check token.
export async function refreshIdToken(
  user: { refreshToken: string } | null,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
  log: () => Promise<void> = async () => {},
  deadlineMs = DEADLINE_MS,
): Promise<string> {
  if (!user) throw new Error("Not signed in yet");
  await log(); // rule 5: the ledger row is written before the request leaves
  const res = await fetchFn(`https://securetoken.googleapis.com/v1/token?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(user.refreshToken)}`,
    signal: AbortSignal.timeout(deadlineMs),
  });
  if (!res.ok) throw new Error(`Sign-in refresh failed (${res.status})`);
  return ((await res.json()) as { id_token: string }).id_token;
}
