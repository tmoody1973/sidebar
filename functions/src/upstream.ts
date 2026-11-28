// Requests to the public data sources. Keys arrive as arguments and never appear in errors or logs.

import { HttpsError } from "firebase-functions/https";

export interface FetchResult {
  status: number;
  body: unknown;
}
export type FetchJson = (url: string, init?: { headers: Record<string, string> }) => Promise<FetchResult>;

const TIMEOUT_MS = 10_000;

export const realFetchJson: FetchJson = async (url, init) => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body: unknown = res.ok ? await res.json() : null;
  return { status: res.status, body };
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
export async function getJson(fetchJson: FetchJson, url: string, init?: { headers: Record<string, string> }): Promise<unknown> {
  let result: FetchResult;
  try {
    result = await fetchJson(url, init);
  } catch {
    throw new HttpsError("unavailable", "The official record could not be reached.");
  }
  if (result.status === 404) throw new HttpsError("not-found", "No official record matches this bill.");
  if (result.status !== 200) throw new HttpsError("unavailable", "The official record could not be reached.");
  return result.body;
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
