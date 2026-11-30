// searchRelated: real bills for a story with no bill number. Code finds the bills from official sources; a model
// (on-device, or the cloud model under the reader's approval) only judges them (rule 4). Input is keywords and member IDs, never article text.

import { HttpsError } from "firebase-functions/https";
import { billIdFromGovinfo, congressForDate, POLICY_AREAS, wiSessionForDate } from "@sidebar/core";
import { error as logError, warn } from "firebase-functions/logger";
import { getJson, type FetchJson } from "./upstream";
import { loadIndex, searchIndex } from "./index/search";
import type { IndexStore } from "./index/store";

export interface RelatedDeps {
  keys: { congress: string; openStates: string };
  fetchJson: FetchJson;
  now: () => Date;
  allowFetch: (uid: string) => boolean;
  /** Each member's current-Congress sponsored bills, shared by all readers (public data). Key: `${memberId}-${congress}`. */
  memberCache: BillCache;
  /** Each phrase's search results, shared by all readers (public data). Key: `${jurisdiction}-${session or congress}-${phrase.toLowerCase()}`. */
  searchCache: BillCache;
  /** The nightly index of official bill descriptions. When it is fresh, searches are answered from it. */
  indexStore: Pick<IndexStore, "read">;
}
/** A bill as the live sources and the caches hold it: no index fields yet. */
export type Found = Omit<RelatedBill, "subjects" | "line" | "source">;
interface BillCache { get(key: string): Promise<{ bills: Found[]; fetchedAt: number } | null>; set(key: string, value: { bills: Found[]; fetchedAt: number }): Promise<void> }
export interface RelatedBill {
  billId: string;
  title: string;
  /** Set when the bill came from the sponsored list of a member the story names; code cites it as the reason. */
  sponsorId: string | null;
  /** The request's keywords, in request order, whose search returned this bill. Empty for a bill that came only from a member's list. */
  matched: string[];
  /** Index only: the bill's official headings that contain every word of a keyword (at most 3). Empty from the live search. */
  subjects: string[];
  /** Index only: the official description line that matches best. Null from the live search. */
  line: string | null;
  /** Which path answered. Old panels ignore it. */
  source: "index" | "live";
}

const MAX_RESULTS = 20;
const PER_MEMBER = 10;
const PER_PHRASE = 10;
const KEYWORD = /^[\p{L}\p{N}][\p{L}\p{N} '’-]{0,39}$/u; // no quotes, colons or parentheses: nothing that changes a search query
const MEMBER_ID = /^[A-Z]\d{6}$/;
// Congress.gov member lists sometimes hang (2026-11-29: a 10 s timeout, then the retry, made the first search 32.7 s).
// A stored member list or phrase result (24 h) skips the request; a stuck first attempt is dropped after 4 s and the retry gets the full 10 s.
const CACHE_MS = 24 * 3_600_000;
// Wisconsin phrases run one at a time, so they get a time budget: no new phrase starts once 20 s have passed.
// A phrase may start just under the budget and take about 19 s (4 s first attempt, a 5 s 429 wait, a 10 s retry),
// so the Wisconsin search ends within about 39 s, inside the callable's 60 s limit.
const SEQUENCE_BUDGET_MS = 20_000;
const FIRST_ATTEMPT = { firstAttemptMs: 4000 };

function parse(data: unknown): { jurisdiction: "us" | "wi"; keywords: string[]; memberIds: string[]; policyAreas: string[]; withSource: boolean } {
  const d = (data ?? {}) as { jurisdiction?: unknown; keywords?: unknown; memberIds?: unknown; policyAreas?: unknown; withSource?: unknown };
  const policyAreas = d.policyAreas === undefined ? [] : d.policyAreas;
  const keywords = Array.isArray(d.keywords) ? d.keywords : null;
  const memberIds = Array.isArray(d.memberIds) ? d.memberIds : [];
  const ok =
    (d.jurisdiction === "us" || d.jurisdiction === "wi") &&
    keywords !== null && keywords.length >= 1 && keywords.length <= 5 && keywords.every((k) => typeof k === "string" && KEYWORD.test(k)) &&
    memberIds.length <= 3 && memberIds.every((m) => typeof m === "string" && MEMBER_ID.test(m)) &&
    (d.withSource === undefined || typeof d.withSource === "boolean") &&
    Array.isArray(policyAreas) && policyAreas.length <= 2 && policyAreas.every((a) => typeof a === "string" && POLICY_AREAS.includes(a));
  if (!ok) throw new HttpsError("invalid-argument", "Search terms are not valid.");
  return { jurisdiction: d.jurisdiction as "us" | "wi", keywords: keywords as string[], memberIds: memberIds as string[], policyAreas: policyAreas as string[], withSource: d.withSource === true };
}

// place: which cache, for the log. Never the key: it holds a search phrase or a member ID.
async function cached(cache: BillCache, place: "member lists" | "phrase results", d: RelatedDeps, key: string, fetch: () => Promise<Found[]>): Promise<Found[]> {
  // A cache that fails must never block the search: fall back to the official source.
  const hit = await cache.get(key).catch(() => null);
  // A list stored by an earlier deployment may lack `matched`: read it as "no phrase known". A damaged entry (not a list,
  // or an item that is not a bill) is never trusted: the list is fetched again, the item is dropped.
  if (hit && Array.isArray(hit.bills) && d.now().getTime() - hit.fetchedAt < CACHE_MS)
    return hit.bills
      .filter((b) => b && typeof b.billId === "string" && typeof b.title === "string")
      .map((b) => ({ ...b, matched: Array.isArray(b.matched) ? b.matched : [] }));
  const bills = await fetch();
  // The error's name only: a message can quote the document path, which is the key.
  await cache.set(key, { bills, fetchedAt: d.now().getTime() }).catch((error: unknown) => warn("Cache write failed", { cache: place, failure: error instanceof Error ? error.name : "error" }));
  return bills;
}

const memberBills = (d: RelatedDeps, memberId: string, congress: number) =>
  cached(d.memberCache, "member lists", d, `${memberId}-${congress}`, () => fetchMemberBills(d, memberId, congress));

async function fetchMemberBills(d: RelatedDeps, memberId: string, congress: number): Promise<Found[]> {
  const url = `https://api.congress.gov/v3/member/${memberId}/sponsored-legislation?format=json&limit=250&api_key=${encodeURIComponent(d.keys.congress)}`;
  type Item = { congress?: number; type?: string; number?: string; title?: string; latestAction?: { actionDate?: string } };
  const items = ((await getJson(d.fetchJson, url, undefined, FIRST_ATTEMPT)) as { sponsoredLegislation?: Item[] } | null)?.sponsoredLegislation ?? [];
  return items
    .filter((i) => i.congress === congress && i.type && i.number && i.title)
    .sort((a, b) => (b.latestAction?.actionDate ?? "").localeCompare(a.latestAction?.actionDate ?? ""))
    .slice(0, PER_MEMBER)
    .map((i) => ({ billId: `us-${congress}-${i.type!.toLowerCase()}-${i.number}`, title: i.title!, sponsorId: memberId, matched: [] }));
}

async function govinfo(d: RelatedDeps, phrase: string, congress: number): Promise<Found[]> {
  const query = `collection:BILLS AND congress:${congress} AND ("${phrase}")`;
  const body = JSON.stringify({ query, pageSize: PER_PHRASE, offsetMark: "*", sorts: [{ field: "score", sortOrder: "DESC" }] });
  const url = `https://api.govinfo.gov/search?api_key=${encodeURIComponent(d.keys.congress)}`;
  const res = (await getJson(d.fetchJson, url, { method: "POST", headers: { "Content-Type": "application/json" }, body }, FIRST_ATTEMPT)) as { results?: { packageId?: string; title?: string }[] } | null;
  return (res?.results ?? []).flatMap((r) => {
    const billId = r.packageId ? billIdFromGovinfo(r.packageId) : null;
    return billId && r.title ? [{ billId, title: r.title, sponsorId: null, matched: [phrase] }] : [];
  });
}

async function openStates(d: RelatedDeps, phrase: string, session: number): Promise<Found[]> {
  const url = new URL("https://v3.openstates.org/bills");
  url.searchParams.set("jurisdiction", "wi");
  url.searchParams.set("session", String(session));
  url.searchParams.set("q", phrase);
  url.searchParams.set("per_page", String(PER_PHRASE));
  const res = (await getJson(d.fetchJson, url.toString(), { headers: { "X-API-KEY": d.keys.openStates } }, FIRST_ATTEMPT)) as { results?: { identifier?: string; title?: string }[] } | null;
  return (res?.results ?? []).flatMap((r) => {
    const m = /^(AB|SB|AJR|SJR)\s?(\d+)$/.exec(r.identifier ?? "");
    return m && r.title ? [{ billId: `wi-${session}-${m[1]!.toLowerCase()}-${m[2]}`, title: r.title, sponsorId: null, matched: [phrase] }] : [];
  });
}

/** Result 1 of each list, then result 2 of each, and so on. */
function interleave(lists: Found[][]): Found[] {
  const longest = Math.max(0, ...lists.map((l) => l.length));
  return Array.from({ length: longest }, (_, i) => lists.flatMap((l) => (l[i] ? [l[i]!] : []))).flat();
}

/** One entry per bill: matched phrases unioned in request order, a non-null sponsorId kept. */
function merge(bills: Found[], keywords: string[]): Found[] {
  const byId = new Map<string, Found>();
  for (const b of bills) {
    const prev = byId.get(b.billId);
    byId.set(b.billId, prev ? { ...prev, sponsorId: prev.sponsorId ?? b.sponsorId, matched: [...prev.matched, ...b.matched] } : b);
  }
  return [...byId.values()].map((b) => ({ ...b, matched: keywords.filter((k) => b.matched.includes(k)) }));
}

/** Like Promise.allSettled, but each call starts only after the previous one settled, and none starts once the budget is spent (the first always runs). */
async function inSequence<T, R>(items: T[], run: (item: T) => Promise<R>, now: () => Date): Promise<PromiseSettledResult<R>[]> {
  const began = now().getTime();
  const out: PromiseSettledResult<R>[] = [];
  for (const [i, item] of items.entries()) {
    if (i > 0 && now().getTime() - began >= SEQUENCE_BUDGET_MS) break;
    out.push((await Promise.allSettled([run(item)]))[0]!);
  }
  return out;
}

/** What a request with `withSource: true` gets: which path answered, even when it found nothing. */
export interface RelatedAnswer { source: "index" | "live"; bills: RelatedBill[] }

/** The bare list for an old panel; `{ source, bills }` when the request says `withSource: true` (rule 5: the panel logs where the words went). */
export async function searchRelatedHandler(data: unknown, uid: string | undefined, d: RelatedDeps): Promise<RelatedBill[] | RelatedAnswer> {
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = parse(data);
  const answer = await answerFor(parsed, uid, d);
  return parsed.withSource ? answer : answer.bills;
}

async function answerFor(parsed: ReturnType<typeof parse>, uid: string, d: RelatedDeps): Promise<RelatedAnswer> {
  const { jurisdiction, memberIds } = parsed;
  // A repeated keyword is searched once; the first spelling wins (the cache key is lowercased).
  const keywords = parsed.keywords.filter((k, i) => parsed.keywords.findIndex((o) => o.toLowerCase() === k.toLowerCase()) === i);
  // Answered from the nightly index when it is fresh: no upstream request, no phrase cache, and the fresh-lookup limit
  // below is NOT counted (it protects the upstream services, which this path never calls).
  const indexId = jurisdiction === "us" ? `us-${congressForDate(d.now())}` : `wi-${wiSessionForDate(d.now())}`;
  const index = await loadIndex(d.indexStore, indexId, d.now().getTime());
  if (index) {
    try {
      // Wisconsin records carry no sponsor, so memberIds has no effect there; policy areas are federal only.
      return { source: "index", bills: searchIndex(index, keywords, { policyAreas: jurisdiction === "us" ? parsed.policyAreas : [], memberIds: jurisdiction === "us" ? memberIds : [] }) };
    } catch (failure) {
      // One malformed stored record must not take the search down until the next build: the live path answers, under its
      // own rules. Logged: the index id and the failure only, never a phrase, member ID or account.
      logError("The bill index search failed; answering from the live search", { id: indexId, reason: failure instanceof Error ? failure.message : "error" });
    }
  }
  if (!d.allowFetch(uid)) throw new HttpsError("resource-exhausted", "Too many searches for now. Try again later.");

  const congress = congressForDate(d.now());
  const period = jurisdiction === "us" ? congress : wiSessionForDate(d.now());
  const phraseSearch = (phrase: string) =>
    cached(d.searchCache, "phrase results", d, `${jurisdiction}-${period}-${phrase.toLowerCase()}`, () => (jurisdiction === "us" ? govinfo(d, phrase, congress) : openStates(d, phrase, period))).then(
      (bills) => bills.map((b) => ({ ...b, matched: [phrase] })), // a stored result is shared by every reader of the phrase, whatever its case
    );
  const members = jurisdiction === "us" ? memberIds.map((id) => memberBills(d, id, congress)) : [];
  // One failing source (a bad member ID, a slow API) must not hide the others.
  // Wisconsin phrases go one after another: Open States answered 429 to five quick requests (see upstream.ts), and a refused phrase drops out.
  const phrases = jurisdiction === "us" ? Promise.allSettled(keywords.map(phraseSearch)) : inSequence(keywords, phraseSearch, d.now);
  const [memberSettled, phraseSettled] = await Promise.all([Promise.allSettled(members), phrases]);
  const unavailable = () => new HttpsError("unavailable", "The official records could not be reached.");
  if ([...memberSettled, ...phraseSettled].every((s) => s.status === "rejected")) throw unavailable();

  const fulfilled = (list: PromiseSettledResult<Found[]>[]) => list.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  // A phrase refused or never started (the budget) means the search is not complete, whatever the other phrases found:
  // the panel may then say "no bill matches" only for a place whose every phrase was searched. Member lists are a bonus
  // source and do not count. The phrases that did answer are already stored, so the reader's Retry asks only for the rest.
  // ponytail: an incomplete place is reported as unreachable; return partial results with a completeness flag (a new
  // response shape, behind a request version so installed panels keep working) if a phrase turns out to fail for good.
  const incomplete = phraseSettled.length < keywords.length || phraseSettled.some((s) => s.status === "rejected");
  if (incomplete) throw unavailable();
  // One round-robin over member lists then phrases, so members cannot crowd phrase results out of the twenty.
  // Only lists that answered take part; each phrase keeps its own request-order rank through `matched`.
  const bills = merge(interleave([...fulfilled(memberSettled), ...fulfilled(phraseSettled)]), keywords)
    .slice(0, MAX_RESULTS)
    .map((b) => ({ ...b, subjects: [], line: null, source: "live" as const }));
  return { source: "live", bills };
}
