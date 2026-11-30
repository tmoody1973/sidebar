// Stories with no bill number (Phase 2.1, decisions 007, 009, 010). The split, after "Beyond Text Generation":
// the model reads the story and picks search phrases; code finds real bills in each place the reader chose and ranks them;
// the model makes one fixed-choice decision per bill (lists of four);
// code decides what is shown and writes every reason from facts (rule 4).

import type { Issues, RelatedJudgment } from "@sidebar/ai";
import { matchMember, sharedKeywords, type Member, type Votes } from "@sidebar/core";
import type { Page } from "./pipeline";
import { blockedWords, words } from "./names";

// subjects, line: official headings and description from the nightly index; a function that predates them sends neither.
// described: set by the panel (never read from the server) for a Wisconsin index answer, whose records have no title:
// `title` then holds the official description line, and the reason says so.
type Candidate = { billId: string; title: string; sponsorId: string | null; matched: string[]; subjects?: string[]; line?: string | null; described?: boolean };
type SearchAnswer = Candidate[] | { source: "index" | "live"; bills: Candidate[] };
// The answer is an object from the new function and a bare array from an older one; the ledger row (firebase.ts) is the only reader of `source`.
const billsOf = (a: SearchAnswer): Candidate[] => (Array.isArray(a) ? a : Array.isArray(a?.bills) ? a.bills : []);

export type Place = "wi" | "us";
export const PLACES: readonly Place[] = ["wi", "us"];
export const PLACE_NAME: Record<Place, string> = { wi: "Wisconsin", us: "Congress" };
export type Stage = { step: "topics" } | { step: "searching"; places: Place[] } | { step: "judging"; count: number };

export interface RelatedDeps {
  members: readonly Member[];
  findIssues(input: { headline: string; text: string }): Promise<Issues>;
  searchRelated(input: { jurisdiction: Place; keywords: string[]; memberIds: string[]; withSource: true; policyAreas?: string[] }): Promise<SearchAnswer>;
  judgeRelatedMany(input: { headline: string; text: string; titles: string[] }): Promise<{ judgment: RelatedJudgment; votes: Votes }[]>;
}

export interface RelatedPick {
  billId: string;
  title: string;
  match: "same policy" | "same area";
  reason: string;
  votes: Votes;
  /** The sponsor as "Rep. Bill Foster", only when code found that lawmaker's surname in the story. For highlights. */
  sponsorName?: string;
}
export type RelatedResult =
  // stopped: judging ended before every found bill was checked (a later list failed); `searched` then names only the
  // places whose bills were judged, so the screen never says a place's bills were checked when they were not.
  | { state: "related"; picks: RelatedPick[]; judged: number; keywords: string[]; searched: Place[]; failed: Place[]; stopped?: true }
  // not-searched: no usable phrase (nothing sent); nothing-found: no bill came back; none-matched: judged, all different
  | { state: "none"; reason: "not-searched" | "nothing-found" | "none-matched"; judged: number; keywords: string[]; searched: Place[] }
  | { state: "error"; searched: Place[]; failed: Place[] };

const LIST_SIZE = 4; // one on-device ask per list of four
const MAX_JUDGED = 8;
const MAX_SHOWN = 3;
const MAX_PHRASES = 5; // the server refuses more
// A "same broad area" verdict is the model's weakest yes. Alone it let the state budget bill (which matches every search
// phrase) and one-word matches ("rate" → "interest rates on late taxes") onto the screen (measured 2026-11-30, decision
// 023). It is shown only with a second tie that code checks: the story names the sponsor, or the title shares at least
// this many of the story's own words. A "same policy" verdict needs none.
const MIN_SHARED_FOR_AREA = 2;
// Words that official titles are full of ("To amend title 5, United States Code…", "…and granting rule-making
// authority"). Sharing them says nothing about the subject, so they do not count toward the tie (stems, as
// sharedKeywords returns them). They may still be quoted in a reason: it is true that both texts use them.
const TITLE_BOILERPLATE = new Set([
  "united", "code", "amend", "title", "section", "chapter", "member", "certain", "various", "requirement", "provision",
  "granting", "rule", "making", "authority", "appropriation", "creating", "requiring", "providing", "penalty", "purpose",
  // Common in official description lines (Wisconsin candidates are compared by their description): "report" is also
  // "reports", "grant" also "grants", as sharedKeywords stems them.
  "report", "created", "grant", "modified", "established", "increased", "revised",
]);

// m: the bill's sponsor, only when code found that lawmaker's surname in the story (never on the model's word alone).
// heading: the bill's first official subject heading, when the index had one (a tie in its own right, written first).
function reasonFor(c: Candidate, shared: string[], m: Member | undefined, place: Place, heading: string | undefined): string {
  const parts: string[] = [];
  if (heading) parts.push(place === "us" ? `Congress.gov files this bill under \u201C${heading}\u201D.` : `The Wisconsin Legislature's subject index files this bill under \u201C${heading}\u201D.`);
  if (m) parts.push(`Sponsored by ${m.chamber === "Senate" ? "Sen." : "Rep."} ${m.nickname ?? m.first} ${m.last}, who is named in this story.`);
  if (shared.length > 0) parts.push(`${c.described ? "Official description" : "Title"} and story both mention: ${shared.slice(0, 3).join(", ")}.`);
  else if (!m && c.matched[0]) parts.push(`Sidebar's search of the official records for \u201C${c.matched[0]}\u201D returned this bill.`);
  return parts.join(" ");
}

// The judge reads the title plus the official description when it adds something; cut by code point, never mid-character.
const JUDGE_TEXT_CHARS = 300;
function judgeText(c: Candidate): string {
  const line = typeof c.line === "string" ? c.line.trim() : "";
  if (!line || line.toLowerCase() === c.title.trim().toLowerCase()) return c.title;
  return [...`${c.title} \u2014 ${line}`].slice(0, JUDGE_TEXT_CHARS).join("");
}

const chunks = <T>(xs: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

export async function findRelated(
  page: Pick<Page, "title" | "text">,
  deps: RelatedDeps,
  places: readonly Place[],
  onStage?: (stage: Stage) => void,
): Promise<RelatedResult> {
  const chosen = PLACES.filter((p) => places.includes(p));
  if (chosen.length === 0) return { state: "none", reason: "not-searched", judged: 0, keywords: [], searched: [] };
  onStage?.({ step: "topics" });
  const issues = await deps.findIssues({ headline: page.title, text: page.text });
  // Names stay on the device: a phrase with any word of a named lawmaker's name (but the first) is dropped; the matched
  // member goes as an ID instead, to the Congress search only. One tokenizer and one blocked list serve the search phrases
  // and the story words, so they cannot drift. Over-blocking costs recall; a leaked name breaks a promise.
  const firstNames = new Set(deps.members.flatMap((m) => words(`${m.first} ${m.nickname ?? ""}`)));
  const blocked = new Set(issues.lawmakers.flatMap((l) => blockedWords(l.name, (w) => firstNames.has(w))));
  const seen = new Set<string>();
  const keywords = [...issues.topics, ...issues.billTerms]
    .filter((t) => !words(t).some((w) => blocked.has(w)))
    .filter((t) => !seen.has(t.toLowerCase()) && !!seen.add(t.toLowerCase()))
    .slice(0, MAX_PHRASES);
  if (keywords.length === 0) return { state: "none", reason: "not-searched", judged: 0, keywords, searched: [] };

  const memberIds = [...new Set(issues.lawmakers.flatMap((l) => matchMember(deps.members, { name: l.name }) ?? []))].slice(0, 3);
  onStage?.({ step: "searching", places: chosen });
  const policyAreas = issues.policyAreas ?? []; // a missing or invalid field was already cleaned to [] by the reader (a test double may omit it)
  const settled = await Promise.allSettled(
    chosen.map((p) => deps.searchRelated({ jurisdiction: p, keywords, memberIds: p === "us" ? memberIds : [], withSource: true, ...(p === "us" && policyAreas.length > 0 ? { policyAreas } : {}) })),
  );
  const searched = chosen.filter((_, i) => settled[i]!.status === "fulfilled");
  const failed = chosen.filter((_, i) => settled[i]!.status === "rejected");
  for (const [i, r] of settled.entries()) if (r.status === "rejected") console.error(`Related-bill search failed (${chosen[i]})`, r.reason);
  if (searched.length === 0) return { state: "error", searched: [], failed };

  // Code ranks, and filters nothing: bills found by more phrases, then more shared title words, then a named sponsor.
  // Lawmaker names are removed first, so "Foster" never matches a foster-care bill.
  const storyWords = words([page.title, ...keywords].join(" ")).filter((w) => !blocked.has(w)).join(" ");
  const perPlace = MAX_JUDGED / searched.length; // places that answered share eight slots: one that answers alone gets all eight (two lists, inside the cloud allowance)
  // A reason cites only words the story itself uses: the shared words for ranking also come from the legislature's terms.
  const said = new Set(words(`${page.title} ${page.text}`));
  // sharedKeywords clips a final "s" ("risks" → "risk", "business" → "busines"): quote the word as the story has it.
  const asSaid = (shared: string[]) => shared.flatMap((w) => (said.has(w) ? [w] : said.has(`${w}s`) ? [`${w}s`] : []));
  // Which search phrase each word belongs to (the first that holds it), normalised as the shared words are: the words of
  // one phrase, or of one hyphenated compound, are one fact and count as one tie ("rate increase" → rate, increase).
  const phraseOf = new Map<string, number>();
  keywords.forEach((k, i) => { for (const w of sharedKeywords(k, k)) if (!phraseOf.has(w)) phraseOf.set(w, i); });
  const lists = settled.flatMap((r, i) => {
    if (r.status !== "fulfilled") return [];
    // The Wisconsin index has no bill titles: its "title" is one subject-index line, arbitrary for a many-line bill. The
    // best-matching official description line is what is shown, judged and compared with the story instead.
    const described = chosen[i] === "wi" && !Array.isArray(r.value) && r.value?.source === "index";
    const ranked = billsOf(r.value)
      // The function is deployed apart from the panel: one that predates `matched` sends none, which means "not known".
      .map((c): Candidate => ({ ...c, matched: Array.isArray(c.matched) ? c.matched : [], described }))
      .map((c) => (described && typeof c.line === "string" && c.line.trim() !== "" ? { ...c, title: c.line.trim() } : c))
      .map((c) => {
        const shared = sharedKeywords(storyWords, c.title);
        return { c, shared, score: 2 * c.matched.length + shared.length + (c.sponsorId ? 1 : 0) };
      })
      .sort((a, b) => b.score - a.score) // stable: the server's order breaks ties
      .slice(0, perPlace);
    return chunks(ranked, LIST_SIZE).map((items) => ({ place: chosen[i]!, items }));
  });
  const planned = lists.reduce((n, l) => n + l.items.length, 0);
  if (planned > 0) onStage?.({ step: "judging", count: planned });

  const picks: (RelatedPick & { score: number })[] = [];
  let judged = 0;
  let stopped = false;
  const judgedPlaces = new Set<Place>();
  for (const { place, items: list } of lists) {
    // One list after another: the on-device model answers one prompt at a time.
    let verdicts: Awaited<ReturnType<RelatedDeps["judgeRelatedMany"]>>;
    try {
      verdicts = await deps.judgeRelatedMany({ headline: page.title, text: page.text, titles: list.map((x) => judgeText(x.c)) });
    } catch (error) {
      // The first list failing, or a later one when nothing was picked, is the caller's error card, never "none matched".
      if (judged === 0) throw error;
      console.error("Related-bill judging stopped after a list failed; keeping the lists already judged", error);
      if (picks.length === 0) throw error;
      stopped = true;
      break;
    }
    judged += list.length;
    judgedPlaces.add(place);
    for (const [i, { c, shared, score }] of list.entries()) {
      const { judgment, votes } = verdicts[i]!;
      if (judgment === "different") continue;
      const quoted = asSaid(shared);
      // The sponsor counts as named only when code finds the surname in the story: the lawmaker list is the model's.
      const sponsor = c.sponsorId ? deps.members.find((m) => m.id === c.sponsorId) : undefined;
      const named = sponsor !== undefined && words(sponsor.last).every((w) => said.has(w)) ? sponsor : undefined;
      // A heading from the index (it holds every word of one search phrase) is one tie; the model's own policy areas never are.
      const heading = Array.isArray(c.subjects) ? c.subjects.find((x) => typeof x === "string" && x.trim() !== "") : undefined;
      const counted = shared.filter((w) => !TITLE_BOILERPLATE.has(w) && asSaid([w]).length > 0);
      // The heading is a second fact only when some counted title word is not one of its own words: "rates" in the title
      // and in "Interest, dividends, interest rates" is one fact counted twice. Same normalisation as the shared words.
      const headingWords = heading ? new Set(sharedKeywords(heading, heading)) : new Set<string>();
      const headingTie = heading !== undefined && counted.some((w) => !headingWords.has(w));
      // A word in no phrase is a tie of its own; the words of one phrase together are one.
      const wordTies = new Set(counted.map((w) => (phraseOf.has(w) ? `phrase ${phraseOf.get(w)}` : `word ${w}`))).size;
      const ties = wordTies + (headingTie ? 1 : 0);
      if (judgment !== "same policy" && !named && ties < MIN_SHARED_FOR_AREA) continue;
      picks.push({ billId: c.billId, title: c.title, match: judgment === "same policy" ? "same policy" : "same area", reason: reasonFor(c, quoted, named, place, headingTie ? heading : undefined), votes, ...(named ? { sponsorName: `${named.chamber === "Senate" ? "Sen." : "Rep."} ${named.nickname ?? named.first} ${named.last}` } : {}), score });
    }
  }
  // Same policy first; then stronger agreement (2 of 2 before 2 of 3); then the code score.
  const strength = (p: RelatedPick) => p.votes.agree / p.votes.asked;
  const shown = [...picks].sort((a, b) => (a.match !== b.match ? (a.match === "same policy" ? -1 : 1) : strength(b) - strength(a) || b.score - a.score)).slice(0, MAX_SHOWN);

  if (shown.length > 0) {
    const picked = shown.map(({ score: _score, ...p }) => p);
    return stopped
      ? { state: "related", judged, keywords, searched: searched.filter((p) => judgedPlaces.has(p)), failed, picks: picked, stopped: true }
      : { state: "related", judged, keywords, searched, failed, picks: picked };
  }
  // A failed place means the search is not complete: never say "no bill matches" on half an answer.
  if (failed.length > 0) return { state: "error", searched, failed };
  return { state: "none", reason: judged === 0 ? "nothing-found" : "none-matched", judged, keywords, searched };
}
