// One plain sentence for the panel footer: what left the device from this page, built from ledger rows.
// The ledger text for lookups and searches is written here too, so the sentence and the rows cannot drift apart.

interface Row { task: string; where: string; door?: string; group?: string; sent: string }

const LOOKUP = "Fetch official record";
const SEARCH = "Search for related bills";

export function lookupSent(label: string, source: string): string {
  return `Bill number: ${label}. Sidebar's server then asked ${source} for this bill.`;
}

// chosenBy: which model picked the search words. "cloud" only after the reader approved the related step in the cloud.
// policyAreas: official category names the request sent (the us request only); the clause is absent when none were sent.
// Joined with "; ": the names themselves hold commas ("Arts, Culture, Religion").
export function searchSent(keywords: readonly string[], memberIds: readonly string[], sources: string, chosenBy: "device" | "cloud" = "device", policyAreas: readonly string[] = []): string {
  const members = (memberIds.length > 0 ? ` Member IDs: ${memberIds.join(", ")}.` : "") + (policyAreas.length > 0 ? ` Policy areas: ${policyAreas.join("; ")}.` : "");
  const opening = chosenBy === "cloud" ? "Search words chosen by the cloud model" : "Search words chosen on your device";
  return `${opening}: ${keywords.join(", ")}.${members} Sidebar's server then searched ${sources}.`;
}

// The {sources} words of a search row. "index": answered from Sidebar's nightly index, so nothing went on to the official
// sites; "live" or no answer: today's wording (the search words may have gone upstream).
export function searchSources(place: "us" | "wi", source?: "index" | "live"): string {
  if (source === "index") return place === "us" ? "Sidebar's index of Congress.gov records" : "Sidebar's index of the Wisconsin Legislature's subject index";
  return place === "us" ? "Congress.gov and GovInfo" : "Open States";
}

// Inverses of the two builders. Lazy groups anchored on the fixed text, so a keyword like "U.S. tariffs" still reads.
const LOOKUP_RE = /^Bill number: ([^,]+), .+\. Sidebar's server then asked .+ for this bill\.$/;
const SEARCH_RE = /^Search words chosen (?:on your device|by the cloud model): (.+?)\.(?: Member IDs: (.+?)\.)?(?: Policy areas: (.+?)\.)? Sidebar's server then searched .+\.$/;

const CLOUD = " The public summary was sent to the cloud.";
const SEE_LEDGER = "Sent from this page: see the privacy ledger.";
const APPROVED = "Article text sent: yes, to the cloud with your approval.";

export function sentSummary(rows: readonly Row[]): string {
  // An approved cloud step is a grouped private cloud row. Any other non-public cloud row fails closed.
  const isApproved = (r: Row) => r.where === "cloud" && r.door === "private" && !!r.group;
  if (rows.some((r) => r.where === "cloud" && r.door !== "public" && !isApproved(r))) return SEE_LEDGER;
  const approved = rows.some(isApproved);
  const numbers = new Set<string>();
  const ids = new Set<string>();
  const words = new Set<string>(); // keywords come from the search rows themselves, so the sentence cannot disagree with the ledger
  const areas = new Set<string>();
  for (const r of rows) {
    if (r.task === SEARCH) {
      const m = SEARCH_RE.exec(r.sent);
      if (!m) return SEE_LEDGER; // fail closed: never "Nothing has been sent." for a row it cannot read
      for (const w of m[1]!.split(", ")) words.add(w);
      if (m[2]) for (const id of m[2].split(", ")) ids.add(id);
      if (m[3]) for (const a of m[3].split("; ")) areas.add(a);
    } else if (r.task === LOOKUP && r.where !== "account" && r.where !== "on-device") {
      const m = LOOKUP_RE.exec(r.sent);
      if (!m) return SEE_LEDGER;
      numbers.add(m[1]!);
    }
  }
  const cloud = rows.some((r) => r.where === "cloud" && r.door === "public") ? CLOUD : "";
  const keywords = [...words];
  const bill = numbers.size === 1 ? "the bill number" : `${numbers.size} bill numbers`;
  const list = `(${keywords.join(", ")})`;
  if (approved && numbers.size === 0 && keywords.length === 0) return `Sent from this page: article text, to the cloud with your approval.${cloud}`;
  if (numbers.size === 0 && keywords.length === 0) return cloud ? `Sent from this page: nothing.${cloud}` : "Nothing has been sent.";
  const lawmakers = `${ids.size} lawmaker ID${ids.size === 1 ? "" : "s"}`;
  const policy = `${areas.size} policy area${areas.size === 1 ? "" : "s"}`;
  let what: string;
  if (ids.size > 0) what = `${numbers.size ? `${bill}, ` : ""}topic keywords ${list}${areas.size ? `, ${policy}` : ""} and ${lawmakers}`;
  else if (areas.size > 0) what = `${numbers.size ? `${bill}, ` : ""}topic keywords ${list} and ${policy}`; // never "only": areas went too
  else {
    const only = approved ? "" : " only"; // "only" would contradict an approved article read
    what = numbers.size && keywords.length ? `${bill} and topic keywords ${list}` : numbers.size ? `${bill}${only}` : approved ? `topic keywords ${list}` : `topic keywords only ${list}`;
  }
  return `Sent from this page: ${what}. ${approved ? APPROVED : "Article text sent: none."}${cloud}`;
}
