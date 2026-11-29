import { describe, expect, it } from "vitest";
import { summaryLanguage } from "../src/language";

describe("summaryLanguage", () => {
  it.each([
    ["es", "es"],
    ["es-MX", "es"],
    ["JA", "ja"],
    ["fr-CA", "fr"],
    ["de", "de"],
    ["en-US", "en"],
    ["pt-BR", "en"],
    ["", "en"],
    [undefined, "en"],
  ])("summaryLanguage(%s) is %s", (input, out) => expect(summaryLanguage(input)).toBe(out));
});
