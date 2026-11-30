// The nightly build: official bill descriptions and subject headings -> one index per place (us-119, wi-2025).
// Sources: GovInfo bulk bill status zips and the Wisconsin Legislature's Subject Index. No key is needed or sent.
// Rule 4: the parsers' output is stored as is; nothing here edits a title, line or heading.

import { error as logError, info, warn } from "firebase-functions/logger";
import { congressForDate, wiSessionForDate } from "@sidebar/core";
import { fieldCoverage, parseBillStatus } from "./billStatus";
import { type IndexStore } from "./store";
import type { IndexedBill } from "./types";
import { groupWisconsin, parseSubjectIndexPage, resolveWisconsin, type SubjectIndexPage } from "./wiSubjectIndex";
import { readZip } from "./zip";

export type { IndexStore };

const CONGRESS_TYPES = ["hr", "s", "hjres", "sjres"] as const;
const WI_FIRST = (session: number) => `https://docs.legis.wisconsin.gov/document/subjectindex/${session}/A`;
const WI_DELAY_MS = 300;
const WI_MAX_PAGES = 600;
const WI_MIN_HEADINGS = 100;
const WI_MAX_UNRESOLVED_SHARE = 0.01;
const WI_HEADING_CHECK_PAGES = 50; // a smaller index is a new session, legitimately small
const WI_ORIGIN = "https://docs.legis.wisconsin.gov";
const MIN_SUBJECT_AGE_DAYS = 60;
const MIN_OLDER_BILLS = 100;
const MAX_UNPARSED_SHARE = 0.05;
const MIN_COVERAGE = { sponsor: 0.9, updated: 0.9, subjects: 0.8 };
const USER_AGENT = "Sidebar-index-builder (public legislative data)";

// ---------- real fetches ----------

async function fetchChecked(url: string, timeoutMs: number): Promise<Response> {
  const { host, pathname } = new URL(url);
  let res: Response;
  try {
    res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    throw new Error(`request to ${host}${pathname} failed: ${error instanceof Error ? error.name : "error"}`);
  }
  if (res.status !== 200) throw new Error(`HTTP ${res.status} from ${host}${pathname}`);
  return res;
}

export const realFetchBytes = async (url: string): Promise<Uint8Array> => new Uint8Array(await (await fetchChecked(url, 120_000)).arrayBuffer());
export const realFetchText = async (url: string): Promise<string> => (await fetchChecked(url, 30_000)).text();

// ---------- guards ----------

/** Refuses an empty index, and one with fewer than half of last build's bills (keeps the old one). */
async function checkAgainstLast(store: IndexStore, id: string, count: number): Promise<void> {
  if (count === 0) throw new Error(`${id}: the build found no bills`);
  const last = await store.count(id);
  if (last !== null && count < last / 2) {
    throw new Error(`${id}: ${count} bills today against ${last} in the index now; keeping the old index`);
  }
}

// ---------- Congress ----------

export interface CongressDeps { fetchBytes(url: string): Promise<Uint8Array>; store: IndexStore; now(): Date }

function parseArchive(type: string, url: string, zip: Uint8Array): { bills: IndexedBill[]; unparsed: number } {
  const bills: IndexedBill[] = [];
  let files = 0;
  for (const file of readZip(zip)) {
    if (!file.name.toLowerCase().endsWith(".xml")) continue;
    files++;
    const bill = parseBillStatus(file.text());
    if (bill) bills.push(bill);
  }
  if (files === 0) throw new Error(`the ${type} archive (${new URL(url).pathname}) has no bill files`);
  const unparsed = files - bills.length;
  if (unparsed > files * MAX_UNPARSED_SHARE) {
    throw new Error(`${unparsed} of ${files} files in ${new URL(url).pathname} did not parse (more than 5%)`);
  }
  return { bills, unparsed };
}

/** Subject terms are assigned some time after introduction, so that guard looks only at bills last acted on more than
 *  60 days ago, and is skipped when fewer than 100 are that old (the first weeks of a new Congress). */
function checkCoverage(id: string, bills: readonly IndexedBill[], now: Date): void {
  const cutoff = new Date(now.getTime() - MIN_SUBJECT_AGE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const older = bills.filter((b) => b.updated !== "" && b.updated < cutoff);
  const all = fieldCoverage(bills);
  const coverage = { ...all, subjects: older.length >= MIN_OLDER_BILLS ? fieldCoverage(older).subjects : 1 };
  for (const field of ["sponsor", "updated", "subjects"] as const) {
    if (coverage[field] < MIN_COVERAGE[field]) {
      throw new Error(`${id}: coverage of ${field} fell to ${coverage[field].toFixed(3)} (needs ${MIN_COVERAGE[field]}); the source's layout may have changed`);
    }
  }
}

export async function buildCongress(d: CongressDeps, congress: number): Promise<{ id: string; count: number }> {
  const id = `us-${congress}`;
  const bills: IndexedBill[] = [];
  let unparsed = 0;
  for (const type of CONGRESS_TYPES) {
    const url = `https://www.govinfo.gov/bulkdata/BILLSTATUS/${congress}/${type}/BILLSTATUS-${congress}-${type}.zip`;
    const parsed = parseArchive(type, url, await d.fetchBytes(url));
    bills.push(...parsed.bills);
    unparsed += parsed.unparsed;
  }
  if (unparsed > 0) warn("Skipped bill status files that did not parse", { id, skipped: unparsed });
  await checkAgainstLast(d.store, id, bills.length);
  checkCoverage(id, bills, d.now());
  await d.store.write(id, bills, d.now().getTime());
  info("Index built", { id, count: bills.length });
  return { id, count: bills.length };
}

// ---------- Wisconsin ----------

export interface WisconsinDeps { fetchText(url: string): Promise<string>; sleep(ms: number): Promise<void>; store: IndexStore; now(): Date }

export async function buildWisconsin(d: WisconsinDeps, session: number): Promise<{ id: string; count: number }> {
  const id = `wi-${session}`;
  const pages: SubjectIndexPage[] = [];
  const seen = new Set<string>();
  let url: string = WI_FIRST(session);
  for (;;) {
    if (seen.size >= WI_MAX_PAGES) throw new Error(`${id}: more than ${WI_MAX_PAGES} pages; the walk is not ending`);
    if (seen.size > 0) await d.sleep(WI_DELAY_MS);
    seen.add(url);
    const page = parseSubjectIndexPage(await d.fetchText(url), session);
    if (page.lines.length === 0) throw new Error(`${id}: page ${seen.size} has no lines; the source's layout may have changed`);
    pages.push(page);
    // The real last page's Down link points to itself; null also ends the walk. Anything else must be a new page on this host.
    if (page.next === null || page.next === url) break;
    if (new URL(page.next).origin !== WI_ORIGIN) throw new Error(`${id}: a Down link leaves ${WI_ORIGIN} (host ${new URL(page.next).host}); not following it`);
    if (seen.has(page.next)) throw new Error(`${id}: the Down links loop back to a page already read (cycle at page ${seen.size})`);
    url = page.next;
  }
  // The pages overlap, so a line's heading comes from its own path and a repeated line counts once.
  const { entries, lines, repeated, unresolved } = resolveWisconsin(pages);
  if (unresolved > lines * WI_MAX_UNRESOLVED_SHARE) {
    throw new Error(`${id}: ${unresolved} of ${lines} lines name a heading that never appears (more than 1%); the source's layout may have changed`);
  }
  const headings = new Set(entries.map((e) => e.heading)).size;
  if (seen.size > WI_HEADING_CHECK_PAGES && headings < WI_MIN_HEADINGS) {
    throw new Error(`${id}: only ${headings} headings in ${seen.size} pages (needs ${WI_MIN_HEADINGS}); the source's layout may have changed`);
  }
  const bills = groupWisconsin(entries);
  await checkAgainstLast(d.store, id, bills.length);
  await d.store.write(id, bills, d.now().getTime());
  info("Index built", { id, count: bills.length, pages: seen.size, lines, repeated, unresolved });
  return { id, count: bills.length };
}

// ---------- the scheduled run ----------

export interface NightlyDeps extends CongressDeps, WisconsinDeps {}

/** Both builds, one after the other. One failing does not stop the other; the run then fails so the scheduler records it. */
export async function runNightlyBuild(d: NightlyDeps): Promise<void> {
  const now = d.now();
  const jobs = [
    { source: `us-${congressForDate(now)}`, run: () => buildCongress(d, congressForDate(now)) },
    { source: `wi-${wiSessionForDate(now)}`, run: () => buildWisconsin(d, wiSessionForDate(now)) },
  ];
  const failed: string[] = [];
  for (const job of jobs) {
    try {
      await job.run();
    } catch (error) {
      failed.push(job.source);
      logError("Index build failed", { source: job.source, reason: error instanceof Error ? error.message : "error" });
    }
  }
  if (failed.length > 0) throw new Error(`Index build failed for ${failed.join(", ")}`);
}
