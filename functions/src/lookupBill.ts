// lookupBill: official record for one bill ID, cached for 6 hours. Facts come only from here.

import { HttpsError } from "firebase-functions/https";
import { displayNumber, fromCongressGov, fromOpenStates, parseBillId, wisconsinAnalysis, type BillRecord } from "@sidebar/core";
import { congressUrl, getJson, openStatesBillUrl, OPEN_STATES_WI_SESSIONS, wisconsinTextUrl, type FetchJson, type FetchText } from "./upstream";

const CACHE_MS = 6 * 3_600_000;

export interface LookupDeps {
  keys: { congress: string; openStates: string };
  fetchJson: FetchJson;
  /** Public web pages (the Wisconsin bill text). */
  fetchText: FetchText;
  cache: { get(billId: string): Promise<BillRecord | null>; set(billId: string, record: BillRecord): Promise<void> };
  now: () => Date;
  /** False when this account has used up its fresh lookups for now. Cached bills are always served. */
  allowFetch: (uid: string) => boolean;
  /** Wisconsin's session list is the same for every bill: kept per server instance (see createTtlCache). */
  wiSessions: (load: () => Promise<unknown>) => Promise<unknown>;
}

// One value kept for ttlMs. A failed load is not kept, so the next call tries again.
export function createTtlCache<T>(ttlMs: number, now: () => number = Date.now): (load: () => Promise<T>) => Promise<T> {
  let entry: { at: number; value: Promise<T> } | null = null;
  return (load) => {
    if (entry && now() - entry.at < ttlMs) return entry.value;
    const value = load();
    entry = { at: now(), value };
    value.catch(() => {
      if (entry?.value === value) entry = null;
    });
    return value;
  };
}

async function federal(d: LookupDeps, congress: number, type: string, number: number): Promise<BillRecord> {
  const url = (part: "" | "actions" | "summaries" | "cosponsors" | "titles") => congressUrl(congress, type, number, part, d.keys.congress);
  const [bill, actions, summaries, cosponsors, titles] = await Promise.all([
    getJson(d.fetchJson, url("")),
    getJson(d.fetchJson, url("actions")),
    getJson(d.fetchJson, url("summaries")),
    getJson(d.fetchJson, url("cosponsors")),
    getJson(d.fetchJson, url("titles")),
  ]);
  return fromCongressGov(bill, actions, summaries, cosponsors, d.now(), titles);
}

// Best effort: a missing analysis must never fail the lookup.
async function analysisFor(d: LookupDeps, session: number, type: string, number: number): Promise<string | null> {
  try {
    return wisconsinAnalysis(await d.fetchText(wisconsinTextUrl(session, type, number)));
  } catch {
    return null;
  }
}

async function wisconsin(d: LookupDeps, session: number, type: string, number: number, identifier: string): Promise<BillRecord> {
  const headers = { headers: { "X-API-KEY": d.keys.openStates } };
  const [bills, jurisdiction] = await Promise.all([
    getJson(d.fetchJson, openStatesBillUrl(session, identifier), headers),
    d.wiSessions(() => getJson(d.fetchJson, OPEN_STATES_WI_SESSIONS, headers)),
  ]);
  const result = (bills as { results?: unknown[] } | null)?.results?.[0];
  if (!result) throw new HttpsError("not-found", "No official record matches this bill.");
  const sessions = (jurisdiction as { legislative_sessions?: { identifier?: string; end_date?: string }[] } | null)?.legislative_sessions ?? [];
  const endDate = sessions.find((s) => s.identifier === String(session))?.end_date ?? null;
  const record = fromOpenStates(result, endDate, d.now());
  if (record.summaryText) return record;
  return { ...record, summaryText: await analysisFor(d, session, type, number) };
}

export async function lookupBillHandler(data: unknown, uid: string | undefined, d: LookupDeps): Promise<BillRecord> {
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const billId = (data as { billId?: unknown } | null)?.billId;
  const parts = typeof billId === "string" ? parseBillId(billId) : null;
  if (!parts || typeof billId !== "string") throw new HttpsError("invalid-argument", "Not a valid bill ID.");

  const cached = await d.cache.get(billId);
  // Records cached before titles (otherTitles) or policy areas were stored are stale.
  if (cached && Array.isArray(cached.otherTitles) && "policyArea" in cached && d.now().getTime() - cached.fetchedAt < CACHE_MS) return cached;
  if (!d.allowFetch(uid)) throw new HttpsError("resource-exhausted", "Too many lookups for now. Try again later.");

  let record: BillRecord;
  try {
    record =
      parts.jurisdiction === "us"
        ? await federal(d, parts.congressOrSession, parts.type, parts.number)
        : await wisconsin(d, parts.congressOrSession, parts.type, parts.number, displayNumber(parts));
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "The official record could not be read.");
  }
  await d.cache.set(billId, record);
  return record;
}
