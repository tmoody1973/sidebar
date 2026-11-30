// Citations for a bill, built by code from record facts only. Body arrives with the Share menu (plan 0D task 4).

import type { BillRecord } from "./record";

export type CitationStyle = "apa" | "mla" | "chicago";

export function citation(_record: BillRecord, _style: CitationStyle): string {
  throw new Error("Citations are not built yet");
}
