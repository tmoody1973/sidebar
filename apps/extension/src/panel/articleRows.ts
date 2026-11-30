import { sentSummary, type LedgerRow } from "@sidebar/core";
import type { Page } from "./pipeline";

// What this panel has written to the ledger for each article, kept for the panel's lifetime, so a card, the offline
// card and the footer all read one source for "what left the device for this article" (decisions 015, 020).
// The rule: nothing shown for an article may claim less than was sent for it. Rows of null mean "not known": no claim.
// Pure functions over an immutable map. Only articleWork.ts calls the writers (a test checks the source).

export type ArticleKey = string;
export interface ArticleEntry {
  /** When work for this article first started (never reset). */
  readonly since: number;
  /** null: not known, so nothing is claimed. */
  readonly rows: readonly LedgerRow[] | null;
  /** Cloud approvals that made a call for this article. The ledger must hold a row for each one, or nothing is claimed. */
  readonly groups: readonly string[];
}
export type ArticleRows = ReadonlyMap<ArticleKey, ArticleEntry>;

/** The article a page is: its URL without the #fragment; with no URL, its title. (readActivePage always gives a URL.) */
export function articleKey(page: Pick<Page, "title" | "url">): ArticleKey {
  if (page.url) return page.url.split("#", 1)[0]!;
  return page.title;
}

// `rows`, then any row of `all` that `isNew` accepts and is not among them (order kept, nothing dropped).
const withNewRows = (rows: readonly LedgerRow[], all: readonly LedgerRow[], isNew: (r: LedgerRow) => boolean): LedgerRow[] => {
  const known = new Set(rows.map((r) => r.id));
  return [...rows, ...all.filter((r) => isNew(r) && !known.has(r.id))];
};

// The entry after the ledger was read (`mine`; null when it could not be). The one place an article's rows are decided:
// - the ledger could not be read: not known, whatever kind of work it was (a device step sends bill numbers and search words too);
// - the entry was not known: rebuilt from everything written since its first start, never from less;
// - a cloud approval made a call and the ledger has no row for it (the call went out, its row did not get written):
//   not known, and it stays so, because no later read of the ledger can supply what is missing.
function settled(entry: ArticleEntry, mine: readonly LedgerRow[] | null, isNew: (r: LedgerRow) => boolean): ArticleEntry {
  if (mine === null) return { ...entry, rows: null };
  const rows = entry.rows === null ? withNewRows([], mine, (r) => r.at >= entry.since) : withNewRows(entry.rows, mine, isNew);
  return { ...entry, rows: entry.groups.every((g) => rows.some((r) => r.group === g)) ? rows : null };
}

/** Work starts for an article: its entry, created at the first start and never reset. */
export function startArticle(all: ArticleRows, key: ArticleKey, now: number): ArticleRows {
  return all.has(key) ? all : new Map(all).set(key, { since: now, rows: [], groups: [] });
}

/**
 * After a piece of work that started at `from`: add the rows written since then.
 * `group`: the cloud approval the work used, if it made a call with it.
 */
// ponytail: the window is by clock time, so rows another article's work wrote while this work ran count for both
// (over-claiming is the safe direction); upgrade: tag each ledger row with the article that wrote it.
export function mergeArticle(all: ArticleRows, key: ArticleKey, mine: readonly LedgerRow[] | null, step: { from: number; group?: string }): ArticleRows {
  const entry = all.get(key) ?? { since: step.from, rows: [], groups: [] };
  const groups = step.group ? [...entry.groups, step.group] : entry.groups;
  return new Map(all).set(key, settled({ ...entry, groups }, mine, (r) => r.at >= step.from));
}

/**
 * A card's summary settled after the read: add the public-door rows written since the article's first start.
 * Rows another article already holds are not left out: saying "The public summary was sent to the cloud." for two
 * articles is an over-claim; losing it for the article that sent it is not allowed.
 */
export function refreshArticle(all: ArticleRows, key: ArticleKey, mine: readonly LedgerRow[] | null): ArticleRows {
  const entry = all.get(key);
  if (!entry) return all;
  return new Map(all).set(key, settled(entry, mine, (r) => r.door === "public" && r.at >= entry.since));
}

/** The footer's sentence for rows in which nothing left the device (core's sentSummary; a test checks the two agree). */
export const NOTHING_SENT = "Nothing has been sent.";

/** What a card says instead when something may have left the device for its article. */
export const LEDGER_SHOWS = "The privacy ledger shows what was sent.";

/**
 * May the panel say that nothing at all left the device? Only when the rows are known and the footer's own sentence
 * for them is the "nothing" one, so no card can say less than the footer does.
 */
export const sentNothing = (rows: readonly LedgerRow[] | null): boolean => rows !== null && sentSummary(rows) === NOTHING_SENT;

/** The rows for an article; null when not known (no key, no entry, or see `settled`): the footer then makes no claim. */
export function rowsFor(all: ArticleRows, key: ArticleKey | null | undefined): readonly LedgerRow[] | null {
  return (key && all.get(key)?.rows) || null;
}
