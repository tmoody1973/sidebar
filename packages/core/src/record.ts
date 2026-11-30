// One shape for an official bill record, whichever source it came from.
// Inputs are untrusted JSON from public APIs, so every field is read defensively.

import { displayNumber, formatBillId, parseBillId, type BillType, type Jurisdiction } from "./billId";
import { congressForDate } from "./dates";
import { safeUrl } from "./labels";

export interface BillAction {
  date: string;
  text: string;
  code: string | null;
  classification: string[];
  chamber: string | null;
}

export interface BillRecord {
  billId: string;
  jurisdiction: Jurisdiction;
  congressOrSession: number;
  displayNumber: string;
  title: string;
  /** Popular or short title, e.g. "One Big Beautiful Bill Act"; shown on cards when present. */
  shortTitle: string | null;
  /** Other distinct titles (short, popular, as introduced), for matching what articles call the bill. */
  otherTitles: string[];
  /** Official Congress.gov policy area (federal bills); null when the source has none (Wisconsin). */
  policyArea?: string | null;
  sponsor: { name: string; party: string | null; state: string | null; district: string | null; url: string | null } | null;
  cosponsorCount: number | null;
  originChamber: "House" | "Senate" | "Assembly" | null;
  actions: BillAction[];
  latestAction: { date: string; text: string } | null;
  lawNumber: string | null;
  summaryText: string | null;
  officialUrl: string;
  sessionEnded: boolean;
  source: "congress.gov" | "openstates";
  fetchedAt: number;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;

const PARTIES: Record<string, string> = { R: "Republican", D: "Democrat", I: "Independent", ID: "Independent Democrat", L: "Libertarian" };
const ORIGINS = ["House", "Senate", "Assembly"] as const;

function origin(v: unknown): BillRecord["originChamber"] {
  return ORIGINS.find((o) => o === v) ?? null;
}

export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

// Wisconsin bill text pages (docs.legis.wisconsin.gov/{session}/related/proposals/{type}{number}) open with
// the Legislative Reference Bureau's official analysis. Open States has no summary for Wisconsin bills.
// ponytail: depends on two fixed headings in the page; if the layout changes this returns null (no summary).
const ANALYSIS_START = "Analysis by the Legislative Reference Bureau";
const ANALYSIS_END = "The people of the state of Wisconsin";
const ANALYSIS_MAX = 8000;

export function wisconsinAnalysis(html: string): string | null {
  const start = html.indexOf(ANALYSIS_START);
  if (start === -1) return null;
  const end = html.indexOf(ANALYSIS_END, start);
  // Start after the heading's closing tag so the heading text itself is not included.
  const body = html.slice(html.indexOf("<", start), end === -1 ? undefined : end);
  const text = stripHtml(body.slice(0, body.lastIndexOf("<") === -1 ? undefined : body.lastIndexOf("<"))).slice(0, ANALYSIS_MAX).trim();
  return text.length > 0 ? text : null;
}

function billId(jurisdiction: Jurisdiction, congressOrSession: number, type: string, number: number): string {
  const id = formatBillId({ jurisdiction, congressOrSession, type: type.toLowerCase() as BillType, number });
  if (!parseBillId(id)) throw new Error(`Record does not form a valid bill ID: ${id}`);
  return id;
}

function federalSponsor(raw: unknown): BillRecord["sponsor"] {
  const s = obj(raw);
  const first = str(s.firstName);
  const last = str(s.lastName);
  if (!first || !last) return null;
  const title = /^(Rep\.|Sen\.|Del\.|Resident Commissioner)/.exec(str(s.fullName) ?? "")?.[1];
  const name = [title, first, str(s.middleName), last].filter(Boolean).join(" ");
  const party = str(s.party);
  return {
    name,
    party: party ? (PARTIES[party] ?? party) : null,
    state: str(s.state),
    district: typeof s.district === "number" ? String(s.district) : str(s.district),
    url: null, // the API returns only an API URL for members, not a public page
  };
}

// Congress.gov /titles: prefer a popular title, then a short title that covers the whole bill.
function federalTitles(titlesRes: unknown, main: string): { shortTitle: string | null; otherTitles: string[] } {
  const titles = arr(obj(titlesRes).titles).map(obj);
  const pick = (test: (type: string) => boolean) =>
    titles.find((t) => test(str(t.titleType) ?? "") && !/portions/i.test(str(t.titleType) ?? ""))?.title;
  const shortTitle = str(pick((type) => /^Popular/i.test(type))) ?? str(pick((type) => /^Short Title/i.test(type)));
  const otherTitles = [...new Set(titles.map((t) => str(t.title)).filter((t): t is string => t !== null && t !== main))].slice(0, 10);
  return { shortTitle, otherTitles };
}

export function fromCongressGov(billRes: unknown, actionsRes: unknown, summariesRes: unknown, cosponsorsRes: unknown, now = new Date(), titlesRes: unknown = null): BillRecord {
  const bill = obj(obj(billRes).bill);
  const congress = Number(bill.congress);
  const number = Number(bill.number);
  const type = str(bill.type) ?? "";
  const id = billId("us", congress, type, number);
  const actions: BillAction[] = arr(obj(actionsRes).actions).map((raw) => {
    const a = obj(raw);
    return { date: day(a.actionDate) ?? "", text: str(a.text) ?? "", code: str(a.actionCode), classification: str(a.type) ? [str(a.type)!] : [], chamber: null };
  });
  const latest = obj(bill.latestAction);
  const summaries = arr(obj(summariesRes).summaries);
  const lastSummary = str(obj(summaries[summaries.length - 1]).text);
  const count = obj(obj(cosponsorsRes).pagination).count;
  const parts = parseBillId(id)!;
  return {
    billId: id,
    jurisdiction: "us",
    congressOrSession: congress,
    displayNumber: displayNumber(parts),
    title: str(bill.title) ?? "",
    ...federalTitles(titlesRes, str(bill.title) ?? ""),
    policyArea: str(obj(bill.policyArea).name),
    sponsor: federalSponsor(arr(bill.sponsors)[0]),
    cosponsorCount: typeof count === "number" ? count : null,
    originChamber: origin(bill.originChamber),
    actions,
    latestAction: str(latest.text) ? { date: day(latest.actionDate) ?? "", text: str(latest.text)! } : null,
    lawNumber: str(obj(arr(bill.laws)[0]).number),
    summaryText: lastSummary ? stripHtml(lastSummary) : null,
    officialUrl: safeUrl(str(bill.legislationUrl) ?? "", "https://www.congress.gov/"),
    sessionEnded: congress < congressForDate(now),
    source: "congress.gov",
    fetchedAt: now.getTime(),
  };
}

const ROLE_PREFIX: Record<string, string> = { Representative: "Rep.", Senator: "Sen." };

function stateSponsor(sponsorships: unknown[]): BillRecord["sponsor"] {
  const primary = obj(sponsorships.map(obj).find((s) => s.primary === true) ?? sponsorships[0]);
  const person = obj(primary.person);
  const role = obj(person.current_role);
  const fullName = str(person.name) ?? str(primary.name);
  if (!fullName) return null;
  const prefix = ROLE_PREFIX[str(role.title) ?? ""];
  return { name: prefix ? `${prefix} ${fullName}` : fullName, party: str(person.party), state: "WI", district: str(role.district), url: null };
}

export function fromOpenStates(raw: unknown, sessionEndDate: string | null, now = new Date()): BillRecord {
  const b = obj(raw);
  const session = Number(str(b.session));
  const [type, num] = (str(b.identifier) ?? "").split(/\s+/);
  const id = billId("wi", session, type ?? "", Number(num));
  const sponsorships = arr(b.sponsorships);
  const sources = arr(b.sources).map((s) => str(obj(s).url)).filter((u): u is string => u !== null);
  const latestText = str(b.latest_action_description);
  const abstract = str(obj(arr(b.abstracts)[0]).abstract);
  return {
    billId: id,
    jurisdiction: "wi",
    congressOrSession: session,
    displayNumber: displayNumber(parseBillId(id)!),
    title: str(b.title) ?? "",
    shortTitle: null,
    policyArea: null,
    otherTitles: [...new Set(arr(b.other_titles).map((t) => str(obj(t).title)).filter((t): t is string => t !== null))].slice(0, 10),
    sponsor: stateSponsor(sponsorships),
    cosponsorCount: sponsorships.length > 0 ? sponsorships.length - 1 : null,
    originChamber: origin(obj(b.from_organization).name),
    actions: arr(b.actions).map((rawAction) => {
      const a = obj(rawAction);
      return { date: day(a.date) ?? "", text: str(a.description) ?? "", code: null, classification: arr(a.classification).filter((c): c is string => typeof c === "string"), chamber: str(obj(a.organization).name) };
    }),
    latestAction: latestText ? { date: day(b.latest_action_date) ?? "", text: latestText } : null,
    lawNumber: null,
    summaryText: abstract,
    officialUrl: safeUrl(sources.find((u) => u.includes("docs.legis.wisconsin.gov")) ?? str(b.openstates_url) ?? "", "https://docs.legis.wisconsin.gov/"),
    sessionEnded: sessionEndDate !== null && now.getTime() > new Date(`${sessionEndDate}T23:59:59Z`).getTime(),
    source: "openstates",
    fetchedAt: now.getTime(),
  };
}
