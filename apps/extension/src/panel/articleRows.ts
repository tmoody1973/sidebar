import type { LedgerRow } from "@sidebar/core";

// What this panel has written to the ledger for each article, kept for the panel's lifetime, so a card, the offline
// card and the footer all read one source for "what left the device for this article" (decisions 015, 020).
// Pure functions over an immutable map; App holds the map in state.

export type ArticleKey = string;
/** since: when work for this article first started (never reset). rows null: a cloud step whose rows could not be read. */
export interface ArticleEntry {
  readonly since: number;
  readonly rows: readonly LedgerRow[] | null;
}
export type ArticleRows = ReadonlyMap<ArticleKey, ArticleEntry>;

/** The article a page is: its URL without the #fragment; with no URL, its title. */
export function articleKey(page: { title: string; url?: string }): ArticleKey {
  if (page.url) return page.url.split("#", 1)[0]!;
  return page.title;
}

// `rows`, then any row of `all` written at or after `from` that is not among them (order kept, nothing dropped).
const withNewRows = (rows: readonly LedgerRow[], all: readonly LedgerRow[], from: number): LedgerRow[] => {
  const known = new Set(rows.map((r) => r.id));
  return [...rows, ...all.filter((r) => r.at >= from && !known.has(r.id))];
};

/** Work starts for an article: its entry, created at the first start and never reset. */
export function startArticle(all: ArticleRows, key: ArticleKey, now: number): ArticleRows {
  return all.has(key) ? all : new Map(all).set(key, { since: now, rows: [] });
}

/**
 * After a piece of work (a read, a related search) that started at `from`: add the rows written since then.
 * `mine` null (the ledger could not be read): a cloud step leaves no claim (null); a device step keeps what was there.
 * An entry at null is rebuilt from its first start: the footer must never say less than was sent.
 */
// ponytail: rows another article's work wrote while this work ran are counted for both (over-claiming is the safe direction);
// upgrade: tag each ledger row with the article that wrote it.
export function mergeArticle(all: ArticleRows, key: ArticleKey, mine: readonly LedgerRow[] | null, step: { from: number; cloud: boolean }): ArticleRows {
  const entry = all.get(key) ?? { since: step.from, rows: [] };
  let rows: readonly LedgerRow[] | null;
  if (mine === null) rows = step.cloud ? null : entry.rows;
  else rows = entry.rows === null ? withNewRows([], mine, entry.since) : withNewRows(entry.rows, mine, step.from);
  return new Map(all).set(key, { ...entry, rows });
}

/**
 * A card's summary settled after the read: add rows written since the article's first start that no other article holds,
 * so a late summary lands in its own article and another article's lookups do not.
 */
export function refreshArticle(all: ArticleRows, key: ArticleKey, mine: readonly LedgerRow[]): ArticleRows {
  const entry = all.get(key);
  if (!entry) return all;
  if (entry.rows === null) return new Map(all).set(key, { ...entry, rows: withNewRows([], mine, entry.since) });
  const others = new Set([...all].flatMap(([k, e]) => (k === key ? [] : (e.rows ?? []).map((r) => r.id))));
  return new Map(all).set(key, { ...entry, rows: withNewRows(entry.rows, mine.filter((r) => !others.has(r.id)), entry.since) });
}

/** The rows for an article; null when unknown or not readable (the footer then makes no claim). */
export function rowsFor(all: ArticleRows, key: ArticleKey | null | undefined): readonly LedgerRow[] | null {
  return (key && all.get(key)?.rows) || null;
}
