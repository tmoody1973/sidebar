// Search the nightly index of official bill descriptions. Every string returned is official text from the index (rule 4).
// Ranking is rarity-weighted word overlap (BM25): a word few bills contain counts for more than a common one,
// and a long record does not win just by being long.

import { KNOWN_POLICY_AREAS, STOP_WORDS } from "@sidebar/core";
import { warn } from "firebase-functions/logger";
import type { RelatedBill } from "../searchRelated";
import type { IndexedBill } from "./types";
import type { IndexStore } from "./store";

const K1 = 1.2;
const B = 0.75;
const HEADING_WEIGHT = 3;
const LINE_WEIGHT = 2;
const TITLE_WEIGHT = 2;
const MAX_REPEAT = 3;
const POLICY_AREA_BOOST = 1.5;
const SPONSOR_SHARE = 0.25;
const MAX_RESULTS = 20;
const MAX_SUBJECTS = 3;

/** Words that carry no subject on their own; dropped like STOP_WORDS. Two-letter subject words ("AI", "UW", "EV") are kept. */
export const FUNCTION_WORDS = new Set([
  "a", "an", "as", "at", "be", "by", "do", "he", "if", "in", "is", "it", "me", "my", "no", "of", "on", "or", "so", "to", "up", "us", "we",
  "all", "and", "any", "are", "but", "can", "did", "for", "had", "has", "her", "him", "his", "how", "its", "may", "nor", "not", "off",
  "our", "out", "own", "per", "she", "the", "too", "was", "who", "why", "yet", "you", "act", "acts", "bill", "bills",
]);

/**
 * The one tokenizer for bills, phrases and headings: lower-cased runs of ASCII letters and digits; one-character,
 * function and stop words dropped; one trailing "s" removed from a word over 3 characters not ending in "ss" and not all digits.
 */
export function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") && !/^\d+$/.test(w) ? w.slice(0, -1) : w));
}

interface Prepared { bags: Map<string, number>[]; lens: number[]; df: Map<string, number>; avgLen: number }

function bagOf(b: IndexedBill): Map<string, number> {
  const bag = new Map<string, number>();
  const add = (text: string, weight: number) => { for (const w of words(text)) bag.set(w, (bag.get(w) ?? 0) + weight); };
  b.subjects.forEach((s) => add(s, HEADING_WEIGHT));
  b.lines.forEach((l) => add(l, LINE_WEIGHT));
  add(b.title, TITLE_WEIGHT);
  return bag;
}

const memo = new WeakMap<readonly IndexedBill[], Prepared>();

/** Tokenises an index once per loaded copy (the array a store read returns); never per request. */
export function prepareIndex(bills: readonly IndexedBill[]): Prepared {
  const hit = memo.get(bills);
  if (hit) return hit;
  const bags = bills.map(bagOf);
  const lens = bags.map((bag) => [...bag.values()].reduce((a, c) => a + c, 0));
  const df = new Map<string, number>();
  for (const bag of bags) for (const w of bag.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const prepared = { bags, lens, df, avgLen: lens.reduce((a, c) => a + c, 0) / Math.max(1, lens.length) };
  memo.set(bills, prepared);
  return prepared;
}

export function searchIndex(
  bills: readonly IndexedBill[],
  keywords: readonly string[],
  opts: { policyAreas: readonly string[]; memberIds: readonly string[] },
): RelatedBill[] {
  const { bags, lens, df, avgLen } = prepareIndex(bills);
  const N = bills.length;
  const idf = (w: string) => Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
  const kwWords = keywords.map((k) => [...new Set(words(k))]);
  const uses = new Map<string, number>();
  for (const w of keywords.flatMap(words)) uses.set(w, (uses.get(w) ?? 0) + 1);
  const query = [...uses].map(([w, n]) => ({ w, q: Math.min(MAX_REPEAT, n), idf: idf(w) }));

  const keywordScores = bills.map((b, i) => {
    const bag = bags[i]!;
    const norm = K1 * (1 - B + (B * lens[i]!) / avgLen);
    let s = 0;
    for (const { w, q, idf: weight } of query) {
      const tf = bag.get(w);
      if (tf) s += (weight * tf * (K1 + 1)) / (tf + norm) * q;
    }
    return opts.policyAreas.includes(b.subjects[0] ?? "") ? s * POLICY_AREA_BOOST : s;
  });
  const best = Math.max(0, ...keywordScores);
  const bonus = best > 0 ? SPONSOR_SHARE * best : 1;
  const sponsored = (b: IndexedBill) => b.sponsorId !== null && opts.memberIds.includes(b.sponsorId);

  const ranked = bills
    .map((b, i) => ({ b, i, score: keywordScores[i]! + (sponsored(b) ? bonus : 0) }))
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score || y.b.updated.localeCompare(x.b.updated) || x.b.billId.localeCompare(y.b.billId))
    .slice(0, MAX_RESULTS);

  const weight = (text: string) => {
    const have = new Set(words(text));
    return query.reduce((a, { w, idf: v }) => a + (have.has(w) ? v : 0), 0);
  };
  return ranked.map(({ b, i }) => {
    const bag = bags[i]!;
    // The panel tells the reader the search for a phrase returned this bill: so every content word of it is in the record.
    const matched = keywords.filter((_, k) => {
      const ws = kwWords[k]!;
      return ws.length > 0 && ws.every((w) => bag.has(w));
    });
    // A heading counts only if it holds every word of one keyword of at least two content words: a lone word ("housing",
    // "public health" → "health") is usually in the title too, so the panel would count one fact twice (decision 023).
    // A policy area (one of 33 broad categories) is far too wide to be evidence: never listed, whatever the phrase.
    const subjects = b.subjects.filter((s) => {
      if (KNOWN_POLICY_AREAS.includes(s)) return false;
      const have = new Set(words(s));
      return kwWords.some((ws) => ws.length >= 2 && ws.every((w) => have.has(w)));
    }).slice(0, MAX_SUBJECTS);
    let line: string | null = null;
    let top = 0;
    for (const l of b.lines) { const v = weight(l); if (v > top) { top = v; line = l; } }
    return { billId: b.billId, title: b.title, sponsorId: sponsored(b) ? b.sponsorId : null, matched, subjects, line, source: "index" as const };
  });
}

// ---- the in-memory copy of each index, one per function instance ----

const REREAD_MS = 3_600_000; // a good copy is re-read after 1 hour
const RETRY_MS = 300_000; // a missing or unreadable index is asked for again after 5 minutes
const MAX_AGE_MS = 72 * 3_600_000; // an index older than this is not used

interface Copy { builtAt: number; bills: IndexedBill[] }
interface Entry { copy: Copy | null; checkedAt: number; /** Wait before the next read: 1 hour after a good read, 5 minutes after a failed or empty one. */ waitMs: number; /** The one read in flight; concurrent callers await it. */ pending?: Promise<void> }
const copies = new WeakMap<object, Map<string, Entry>>();

/** The index `id` if it is fresh (under 72 hours old), else null. Never throws. */
export async function loadIndex(store: Pick<IndexStore, "read">, id: string, nowMs: number): Promise<readonly IndexedBill[] | null> {
  const byId = copies.get(store) ?? new Map<string, Entry>();
  copies.set(store, byId);
  const entry = byId.get(id) ?? { copy: null, checkedAt: Number.NEGATIVE_INFINITY, waitMs: 0 };
  byId.set(id, entry);
  if (!entry.pending && nowMs - entry.checkedAt >= entry.waitMs) {
    entry.pending = readInto(entry, store, id, nowMs);
  }
  await entry.pending;
  return entry.copy && nowMs - entry.copy.builtAt < MAX_AGE_MS ? entry.copy.bills : null;
}

async function readInto(entry: Entry, store: Pick<IndexStore, "read">, id: string, nowMs: number): Promise<void> {
  try {
    const read = await store.read(id);
    // The same builtAt keeps the copy already tokenised; a newer one replaces it.
    if (read) {
      entry.copy = read.builtAt === entry.copy?.builtAt ? entry.copy : read;
      entry.waitMs = REREAD_MS;
    } else failed(entry, id, nowMs, "no index found");
  } catch (error) {
    failed(entry, id, nowMs, error instanceof Error ? error.message : "read failed");
  } finally {
    entry.checkedAt = nowMs;
    entry.pending = undefined;
  }
}

/** A failed or empty read keeps a copy still under 72 hours old (asked again in 5 minutes); otherwise there is no index. */
function failed(entry: Entry, id: string, nowMs: number, reason: string): void {
  entry.waitMs = RETRY_MS;
  const usable = entry.copy !== null && nowMs - entry.copy.builtAt < MAX_AGE_MS;
  // Only the index id and the reason are logged: never a phrase, member ID or account.
  if (usable || reason !== "no index found") warn("Could not re-read the bill index", { id, reason });
  if (!usable) entry.copy = null;
}
