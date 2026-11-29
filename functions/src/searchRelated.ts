// searchRelated: real bills for a story with no bill number. Code finds the bills from official sources;
// the on-device model only ranks them (rule 4). Input is keywords and member IDs, never article text.

import { HttpsError } from "firebase-functions/https";
import { billIdFromGovinfo, congressForDate, wiSessionForDate } from "@sidebar/core";
import { warn } from "firebase-functions/logger";
import { getJson, type FetchJson } from "./upstream";

export interface RelatedDeps {
  keys: { congress: string; openStates: string };
  fetchJson: FetchJson;
  now: () => Date;
  allowFetch: (uid: string) => boolean;
  /** Each member's current-Congress sponsored bills, shared by all readers (public data). Key: `${memberId}-${congress}`. */
  memberCache: { get(key: string): Promise<{ bills: RelatedBill[]; fetchedAt: number } | null>; set(key: string, value: { bills: RelatedBill[]; fetchedAt: number }): Promise<void> };
}
export interface RelatedBill {
  billId: string;
  title: string;
  /** Set when the bill came from the sponsored list of a member the story names; code cites it as the reason. */
  sponsorId: string | null;
}

const MAX_RESULTS = 20;
const PER_MEMBER = 10;
const KEYWORD = /^[\p{L}\p{N}][\p{L}\p{N} '’-]{0,39}$/u; // no quotes, colons or parentheses: nothing that changes a search query
const MEMBER_ID = /^[A-Z]\d{6}$/;
// Congress.gov member lists sometimes hang (2026-11-29: a 10 s timeout, then the retry, made the first search 32.7 s).
// A stored list skips the request; a stuck first attempt is dropped after 4 s and the retry gets the full 10 s.
const MEMBER_CACHE_MS = 24 * 3_600_000;
const FIRST_ATTEMPT = { firstAttemptMs: 4000 };

function parse(data: unknown): { jurisdiction: "us" | "wi"; keywords: string[]; memberIds: string[] } {
  const d = (data ?? {}) as { jurisdiction?: unknown; keywords?: unknown; memberIds?: unknown };
  const keywords = Array.isArray(d.keywords) ? d.keywords : null;
  const memberIds = Array.isArray(d.memberIds) ? d.memberIds : [];
  const ok =
    (d.jurisdiction === "us" || d.jurisdiction === "wi") &&
    keywords !== null && keywords.length >= 1 && keywords.length <= 5 && keywords.every((k) => typeof k === "string" && KEYWORD.test(k)) &&
    memberIds.length <= 3 && memberIds.every((m) => typeof m === "string" && MEMBER_ID.test(m));
  if (!ok) throw new HttpsError("invalid-argument", "Search terms are not valid.");
  return { jurisdiction: d.jurisdiction as "us" | "wi", keywords: keywords as string[], memberIds: memberIds as string[] };
}

async function memberBills(d: RelatedDeps, memberId: string, congress: number): Promise<RelatedBill[]> {
  const key = `${memberId}-${congress}`;
  // A cache that fails must never block the search: fall back to Congress.gov.
  const cached = await d.memberCache.get(key).catch(() => null);
  if (cached && d.now().getTime() - cached.fetchedAt < MEMBER_CACHE_MS) return cached.bills;
  const bills = await fetchMemberBills(d, memberId, congress);
  await d.memberCache.set(key, { bills, fetchedAt: d.now().getTime() }).catch((error: unknown) => warn("Member cache write failed", { key, error: String(error) }));
  return bills;
}

async function fetchMemberBills(d: RelatedDeps, memberId: string, congress: number): Promise<RelatedBill[]> {
  const url = `https://api.congress.gov/v3/member/${memberId}/sponsored-legislation?format=json&limit=250&api_key=${encodeURIComponent(d.keys.congress)}`;
  type Item = { congress?: number; type?: string; number?: string; title?: string; latestAction?: { actionDate?: string } };
  const items = ((await getJson(d.fetchJson, url, undefined, FIRST_ATTEMPT)) as { sponsoredLegislation?: Item[] } | null)?.sponsoredLegislation ?? [];
  return items
    .filter((i) => i.congress === congress && i.type && i.number && i.title)
    .sort((a, b) => (b.latestAction?.actionDate ?? "").localeCompare(a.latestAction?.actionDate ?? ""))
    .slice(0, PER_MEMBER)
    .map((i) => ({ billId: `us-${congress}-${i.type!.toLowerCase()}-${i.number}`, title: i.title!, sponsorId: memberId }));
}

async function govinfo(d: RelatedDeps, keywords: string[], congress: number, join: "AND" | "OR"): Promise<RelatedBill[]> {
  const query = `collection:BILLS AND congress:${congress} AND (${keywords.map((k) => `"${k}"`).join(` ${join} `)})`;
  const body = JSON.stringify({ query, pageSize: 25, offsetMark: "*", sorts: [{ field: "score", sortOrder: "DESC" }] });
  const url = `https://api.govinfo.gov/search?api_key=${encodeURIComponent(d.keys.congress)}`;
  const res = (await getJson(d.fetchJson, url, { method: "POST", headers: { "Content-Type": "application/json" }, body }, FIRST_ATTEMPT)) as { results?: { packageId?: string; title?: string }[] } | null;
  return (res?.results ?? []).flatMap((r) => {
    const billId = r.packageId ? billIdFromGovinfo(r.packageId) : null;
    return billId && r.title ? [{ billId, title: r.title, sponsorId: null }] : [];
  });
}

async function openStates(d: RelatedDeps, keywords: string[], session: number): Promise<RelatedBill[]> {
  const url = new URL("https://v3.openstates.org/bills");
  url.searchParams.set("jurisdiction", "wi");
  url.searchParams.set("session", String(session));
  url.searchParams.set("q", keywords.join(" "));
  url.searchParams.set("per_page", "20");
  const res = (await getJson(d.fetchJson, url.toString(), { headers: { "X-API-KEY": d.keys.openStates } }, FIRST_ATTEMPT)) as { results?: { identifier?: string; title?: string }[] } | null;
  return (res?.results ?? []).flatMap((r) => {
    const m = /^(AB|SB|AJR|SJR)\s?(\d+)$/.exec(r.identifier ?? "");
    return m && r.title ? [{ billId: `wi-${session}-${m[1]!.toLowerCase()}-${m[2]}`, title: r.title, sponsorId: null }] : [];
  });
}

export async function searchRelatedHandler(data: unknown, uid: string | undefined, d: RelatedDeps): Promise<RelatedBill[]> {
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const { jurisdiction, keywords, memberIds } = parse(data);
  if (!d.allowFetch(uid)) throw new HttpsError("resource-exhausted", "Too many searches for now. Try again later.");

  const congress = congressForDate(d.now());
  const sources: Promise<RelatedBill[]>[] =
    jurisdiction === "us"
      ? [
          ...memberIds.map((id) => memberBills(d, id, congress)),
          // All phrases first; if that finds little, add any-phrase results after it (AND alone found 2 loose hits for E1).
          govinfo(d, keywords, congress, "AND").then(async (r) =>
            r.length >= 5 || keywords.length === 1 ? r : [...r, ...(await govinfo(d, keywords, congress, "OR").catch(() => []))],
          ),
        ]
      : [openStates(d, keywords, wiSessionForDate(d.now()))];
  // One failing source (a bad member ID, a slow API) must not hide the others.
  const settled = await Promise.allSettled(sources);
  if (settled.every((s) => s.status === "rejected")) throw new HttpsError("unavailable", "The official records could not be reached.");

  const seen = new Set<string>();
  return settled
    .flatMap((s) => (s.status === "fulfilled" ? s.value : []))
    .filter((b) => (seen.has(b.billId) ? false : (seen.add(b.billId), true)))
    .slice(0, MAX_RESULTS);
}
