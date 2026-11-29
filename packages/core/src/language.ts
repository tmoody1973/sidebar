// Languages Chrome's on-device model can write (Prompt API docs: en, ja, es, de, fr).

export type SummaryLanguage = "en" | "es" | "ja" | "fr" | "de";

const SUPPORTED: readonly SummaryLanguage[] = ["en", "es", "ja", "fr", "de"];

// "es-MX" -> "es"; anything else, or no language, -> English.
export function summaryLanguage(lang: string | undefined): SummaryLanguage {
  const primary = (lang ?? "").split("-")[0]!.toLowerCase();
  return SUPPORTED.find((l) => l === primary) ?? "en";
}
