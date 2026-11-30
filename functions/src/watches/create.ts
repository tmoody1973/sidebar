// createWatch: the reader's own words, saved to their account on purpose (the opt-in), with the bills that match now.
// Validates again what the page already checked (the server never trusts the page), enforces the caps, and lists the
// current matches through the same search the panel uses. No model call. Never logs a word or an account.

import { HttpsError } from "firebase-functions/https";
import { warn } from "firebase-functions/logger";
import { MEMBERS_US, parseWatchKeywords, placesOf, type WatchPlace, type WatchWhere } from "@sidebar/core";
import { searchRelatedHandler, type RelatedAnswer, type RelatedDeps } from "../searchRelated";
import { CREATE_MATCHES_PER_PLACE, MAX_WATCHES, type NewMatch, type WatchStore } from "./types";

export interface CreateDeps { related: RelatedDeps; store: WatchStore; allow(uid: string): boolean; now(): Date }
export interface CreateResult { watchId: string; matches: number; existing: boolean }

const WHERES: readonly WatchWhere[] = ["both", "us", "wi"];

function parse(data: unknown): { keywords: string[]; where: WatchWhere; from: "typed" | "article" } {
  const d = (data ?? {}) as { keywords?: unknown; where?: unknown; from?: unknown };
  const invalid = (message: string) => new HttpsError("invalid-argument", message);
  const list = d.keywords;
  // A comma inside a phrase would be split into two by the shared parser, so it is refused here.
  if (!Array.isArray(list) || !list.every((k) => typeof k === "string" && !k.includes(","))) throw invalid("Enter a few words about an issue, such as school funding.");
  if (!WHERES.includes(d.where as WatchWhere)) throw invalid("Choose where to look.");
  if (d.from !== "typed" && d.from !== "article") throw invalid("This watch could not be created.");
  const words = parseWatchKeywords(list.join(", "), MEMBERS_US);
  if (!words.ok) throw invalid(words.message);
  return { keywords: words.keywords, where: d.where as WatchWhere, from: d.from };
}

/** Matching bills of one place, best first. A place that cannot be searched is reported, not thrown. */
async function matchesIn(place: WatchPlace, keywords: string[], uid: string, d: CreateDeps): Promise<NewMatch[] | null> {
  try {
    const answer = (await searchRelatedHandler({ jurisdiction: place, keywords, withSource: true }, uid, d.related)) as RelatedAnswer;
    return answer.bills
      .filter((b) => b.matched.length > 0)
      .slice(0, CREATE_MATCHES_PER_PLACE)
      .map((b) => ({ billId: b.billId, title: b.title, foundAt: d.now() }));
  } catch (failure) {
    // The place and the error's name only: never a phrase or an account.
    warn("A place could not be searched while creating a watch", { place, failure: failure instanceof Error ? failure.name : "error" });
    return null;
  }
}

export async function createWatchHandler(data: unknown, uid: string | undefined, d: CreateDeps): Promise<CreateResult> {
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const { keywords, where, from } = parse(data);
  if (!d.allow(uid)) throw new HttpsError("resource-exhausted", "Too many topic watches created today. Try again tomorrow.");
  const same = await d.store.findSame(uid, keywords, where);
  if (same) return { watchId: same, matches: 0, existing: true };
  // ponytail: count then create is not atomic; two calls at once could make an 11th. The 20-a-day limit bounds it; use a transaction if it matters.
  if ((await d.store.count(uid)) >= MAX_WATCHES) throw new HttpsError("resource-exhausted", `You have ${MAX_WATCHES} topic watches. Delete one to add another.`);

  const places = placesOf(where);
  const results = await Promise.all(places.map((p) => matchesIn(p, keywords, uid, d)));
  const skipped = places.filter((_, i) => results[i] === null);
  const matches = results.flatMap((r) => r ?? []);
  const now = d.now();
  const watchId = await d.store.create(uid, { keywords, where, from, paused: false, createdAt: now, lastRunAt: now, skipped }, matches);
  return { watchId, matches: matches.length, existing: false };
}
