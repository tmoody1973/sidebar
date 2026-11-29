// Requests to the public data sources. Keys arrive as arguments and never appear in errors or logs.

import { HttpsError } from "firebase-functions/https";
import { warn } from "firebase-functions/logger";

export interface FetchResult {
  status: number;
  /** From a 429's Retry-After header (seconds), when the server sends one. */
  retryAfterMs?: number;
  body: unknown;
}
/** timeoutMs: this attempt only; defaults to TIMEOUT_MS. */
export type FetchInit = { headers?: Record<string, string>; method?: "GET" | "POST"; body?: string; timeoutMs?: number };
export type FetchJson = (url: string, init?: FetchInit) => Promise<FetchResult>;

const TIMEOUT_MS = 10_000;

// Retry-After is either seconds or an HTTP date (RFC 9110). Anything else, or a time already past: no hint.
export function retryAfterMs(header: string | null, now: number): number | undefined {
  if (!header) return undefined;
  const ms = /^\d+$/.test(header.trim()) ? Number(header) * 1000 : Date.parse(header) - now;
  return ms > 0 ? ms : undefined;
}

export const realFetchJson: FetchJson = async (url, init) => {
  const { timeoutMs = TIMEOUT_MS, ...rest } = init ?? {};
  const res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  const body: unknown = res.ok ? await res.json() : null;
  const wait = res.status === 429 ? retryAfterMs(res.headers.get("retry-after"), Date.now()) : undefined;
  return { status: res.status, body, ...(wait ? { retryAfterMs: wait } : {}) };
};

export type FetchText = (url: string) => Promise<string>;

export const realFetchText: FetchText = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
};

export function wisconsinTextUrl(session: number, type: string, number: number): string {
  return `https://docs.legis.wisconsin.gov/${session}/related/proposals/${type}${number}`;
}

// Any failure becomes a fixed message, so nothing from the URL (which holds the key) can leak.
// Timeouts, 429 and 5xx get one retry; every failure is logged with host and path only (no query string, no key).
// firstAttemptMs: give up on a stuck first attempt sooner; the retry always gets the full TIMEOUT_MS.
// A 429 ("too many requests") waits before the retry: an instant retry hit the same limit (Open States,
// 2026-11-29, a story citing 5 Wisconsin bills). Timeouts and 5xx retry at once.
const RATE_LIMIT_WAIT_MS = 2000;
const RATE_LIMIT_MAX_WAIT_MS = 5000;
const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function getJson(
  fetchJson: FetchJson,
  url: string,
  init?: FetchInit,
  opts?: { firstAttemptMs?: number; sleep?: (ms: number) => Promise<void> },
): Promise<unknown> {
  const where = (() => {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  })();
  for (let attempt = 1; ; attempt++) {
    let result: FetchResult | null = null;
    let failure: string;
    try {
      result = await fetchJson(url, attempt === 1 && opts?.firstAttemptMs ? { ...init, timeoutMs: opts.firstAttemptMs } : init);
      if (result.status === 200) return result.body;
      if (result.status === 404) throw new HttpsError("not-found", "No official record matches this bill.");
      failure = `HTTP ${result.status}`;
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      failure = error instanceof Error ? error.name : "error";
    }
    const retryable = result === null || result.status === 429 || result.status >= 500;
    warn("Upstream request failed", { where, failure, attempt });
    if (!retryable || attempt === 2) throw new HttpsError("unavailable", "The official record could not be reached.");
    if (result?.status === 429) await (opts?.sleep ?? realSleep)(Math.min(result.retryAfterMs ?? RATE_LIMIT_WAIT_MS, RATE_LIMIT_MAX_WAIT_MS));
  }
}

export function congressUrl(congress: number, type: string, number: number, part: "" | "actions" | "summaries" | "cosponsors" | "titles", key: string): string {
  const path = part ? `/${part}` : "";
  const limit = part === "actions" ? "&limit=250" : part === "cosponsors" ? "&limit=1" : part === "titles" ? "&limit=50" : "";
  return `https://api.congress.gov/v3/bill/${congress}/${type}/${number}${path}?format=json${limit}&api_key=${encodeURIComponent(key)}`;
}

export function openStatesBillUrl(session: number, identifier: string): string {
  const url = new URL("https://v3.openstates.org/bills");
  url.searchParams.set("jurisdiction", "wi");
  url.searchParams.set("session", String(session));
  url.searchParams.set("identifier", identifier);
  for (const include of ["actions", "sponsorships", "abstracts", "sources", "other_titles"]) url.searchParams.append("include", include);
  return url.toString();
}

export const OPEN_STATES_WI_SESSIONS =
  "https://v3.openstates.org/jurisdictions/ocd-jurisdiction%2Fcountry:us%2Fstate:wi%2Fgovernment?include=legislative_sessions";
