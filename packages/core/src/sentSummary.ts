// One plain sentence for the panel footer: what left the device from this page, built from ledger rows.

interface Row { task: string; where: string; sent: string }

export function sentSummary(rows: readonly Row[]): string {
  const numbers = new Set<string>();
  const ids = new Set<string>();
  const words = new Set<string>(); // keywords come from the search rows themselves, so the sentence cannot disagree with the ledger
  for (const r of rows) {
    const k = r.task === "Search for related bills" ? /^Search words chosen on your device: ([^.]+)\./.exec(r.sent) : null;
    if (k) for (const w of k[1]!.split(", ")) words.add(w);
    const m = r.task === "Search for related bills" ? / Member IDs: ([^.]+)\./.exec(r.sent) : null;
    if (m) for (const id of m[1]!.split(", ")) ids.add(id);
  }
  const keywords = [...words];
  for (const r of rows) {
    if (r.task !== "Fetch official record" || r.where === "account" || r.where === "on-device") continue;
    const m = /^Bill number: ([^,]+),/.exec(r.sent);
    if (m) numbers.add(m[1]!);
  }
  const bill = numbers.size === 1 ? "the bill number" : `${numbers.size} bill numbers`;
  const list = `(${keywords.join(", ")})`;
  if (numbers.size === 0 && keywords.length === 0) return "Nothing has been sent.";
  const lawmakers = `${ids.size} lawmaker ID${ids.size === 1 ? "" : "s"}`;
  let what: string;
  if (ids.size > 0) what = `${numbers.size ? `${bill}, ` : ""}topic keywords ${list} and ${lawmakers}`;
  else what = numbers.size && keywords.length ? `${bill} and topic keywords ${list}` : numbers.size ? `${bill} only` : `topic keywords only ${list}`;
  return `Sent from this page: ${what}. Article text sent: none.`;
}
