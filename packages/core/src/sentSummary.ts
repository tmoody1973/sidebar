// One plain sentence for the panel footer: what left the device from this page, built from ledger rows.
// The ledger text for lookups and searches is written here too, so the sentence and the rows cannot drift apart.

interface Row { task: string; where: string; door?: string; sent: string }

const LOOKUP = "Fetch official record";
const SEARCH = "Search for related bills";

export function lookupSent(label: string, source: string): string {
  return `Bill number: ${label}. Sidebar's server then asked ${source} for this bill.`;
}

export function searchSent(keywords: readonly string[], memberIds: readonly string[], sources: string): string {
  const members = memberIds.length > 0 ? ` Member IDs: ${memberIds.join(", ")}.` : "";
  return `Search words chosen on your device: ${keywords.join(", ")}.${members} Sidebar's server then searched ${sources}.`;
}

// Inverses of the two builders. Lazy groups anchored on the fixed text, so a keyword like "U.S. tariffs" still reads.
const LOOKUP_RE = /^Bill number: ([^,]+), .+\. Sidebar's server then asked .+ for this bill\.$/;
const SEARCH_RE = /^Search words chosen on your device: (.+?)\.(?: Member IDs: (.+?)\.)? Sidebar's server then searched .+\.$/;

const CLOUD = " The public summary was sent to the cloud.";
const SEE_LEDGER = "Sent from this page: see the privacy ledger.";

export function sentSummary(rows: readonly Row[]): string {
  // Fails closed on any cloud row that is not the public summary; the proper wording for consented cloud article reads comes with that feature.
  if (rows.some((r) => r.where === "cloud" && r.door !== "public")) return SEE_LEDGER;
  const numbers = new Set<string>();
  const ids = new Set<string>();
  const words = new Set<string>(); // keywords come from the search rows themselves, so the sentence cannot disagree with the ledger
  for (const r of rows) {
    if (r.task === SEARCH) {
      const m = SEARCH_RE.exec(r.sent);
      if (!m) return SEE_LEDGER; // fail closed: never "Nothing has been sent." for a row it cannot read
      for (const w of m[1]!.split(", ")) words.add(w);
      if (m[2]) for (const id of m[2].split(", ")) ids.add(id);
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
  if (numbers.size === 0 && keywords.length === 0) return cloud ? `Sent from this page: nothing.${cloud}` : "Nothing has been sent.";
  const lawmakers = `${ids.size} lawmaker ID${ids.size === 1 ? "" : "s"}`;
  let what: string;
  if (ids.size > 0) what = `${numbers.size ? `${bill}, ` : ""}topic keywords ${list} and ${lawmakers}`;
  else what = numbers.size && keywords.length ? `${bill} and topic keywords ${list}` : numbers.size ? `${bill} only` : `topic keywords only ${list}`;
  return `Sent from this page: ${what}. Article text sent: none.${cloud}`;
}
