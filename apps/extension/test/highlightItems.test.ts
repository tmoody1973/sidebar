import { describe, expect, it } from "vitest";
import { highlightItems, sponsorMentions } from "../src/panel/highlightItems";
import type { CardResult, PipelineResult } from "../src/panel/pipeline";
import type { RelatedResult } from "../src/panel/related";

const card = (mention: string, sponsor: string | null): CardResult =>
  ({ kind: "card", mention, record: { sponsor: sponsor ? { name: sponsor, party: null, state: null, district: null, url: null } : null } }) as unknown as CardResult;
const results = (cards: CardResult[]): PipelineResult => ({ state: "results", cards, dropped: 0 });
const TEXT = "Supporters of H.R. 1234, led by Rep. Dana Whitfield, said it would pass.\n\nThe Joint Legislative Council met.";

describe("sponsorMentions: a lawmaker only as the story writes them, with a title or a first name", () => {
  it("finds the full form", () => {
    expect(sponsorMentions("Supporters, led by Rep. Dana Whitfield, said", "Rep. Dana Whitfield")).toEqual(["Rep. Dana Whitfield"]);
  });
  it("finds title plus surname", () => {
    expect(sponsorMentions("Representative Whitfield said", "Rep. Dana Whitfield")).toEqual(["Representative Whitfield"]);
  });
  it("never a bare surname", () => {
    expect(sponsorMentions("Baldwin said", "Sen. Tammy Baldwin")).toEqual([]);
  });
  it("never a bare surname that is also a common word", () => {
    expect(sponsorMentions("foster care rules and Foster said", "Rep. Bill Foster")).toEqual([]);
  });
  it("keeps a hyphenated surname whole", () => {
    expect(sponsorMentions("Rep. Alexandria Ocasio-Cortez spoke", "Rep. Alexandria Ocasio-Cortez")).toEqual(["Rep. Alexandria Ocasio-Cortez"]);
  });
  it("skips a middle initial the story leaves out", () => {
    expect(sponsorMentions("Rep. Jodey Arrington said", "Rep. Jodey C. Arrington")).toEqual(["Rep. Jodey Arrington"]);
  });
  it("a name with no role prefix (a Wisconsin committee) is not a person", () => {
    expect(sponsorMentions("the Joint Legislative Council met", "Joint Legislative Council")).toEqual([]);
  });
  it("a title from the other chamber is a different person: Rep. Mike Johnson is not 'Senator Johnson'", () => {
    expect(sponsorMentions("Sen. Ron Johnson spoke. Senator Johnson said more.", "Rep. Mike Johnson")).toEqual([]);
  });
  it("title and surname alone is dropped when the story names a different first name with that surname", () => {
    expect(sponsorMentions("Rep. Bobby Scott, Rep. Scott", "Rep. David Scott")).toEqual([]);
    expect(sponsorMentions("Rep. David Scott said. Rep. Scott agreed.", "Rep. David Scott")).toEqual(["Rep. David Scott", "Rep. Scott"]);
  });
  it("an accented first name or an initial also marks 'Rep. Scott' as ambiguous", () => {
    expect(sponsorMentions("Rep. Ángel Scott said. Rep. Scott agreed.", "Rep. David Scott")).toEqual([]);
    expect(sponsorMentions("Rep. B. Scott said. Rep. Scott agreed.", "Rep. David Scott")).toEqual([]);
  });
  it("lists each distinct form once, in text order", () => {
    expect(sponsorMentions("Rep. Dana Whitfield said. Later Dana Whitfield and Rep. Dana Whitfield again.", "Rep. Dana Whitfield")).toEqual(["Rep. Dana Whitfield", "Dana Whitfield"]);
  });
});

describe("highlightItems", () => {
  it('a resolved card gives its mention as "bill" and its sponsor as "person"', () => {
    expect(highlightItems({ text: TEXT, result: results([card("H.R. 1234", "Rep. Dana Whitfield")]), related: null })).toEqual([
      { kind: "bill", text: "H.R. 1234" },
      { kind: "person", text: "Rep. Dana Whitfield" },
    ]);
  });

  it("lookup-error cards, offline numbers and dropped candidates give nothing", () => {
    const err: CardResult = { kind: "lookup-error", billId: "us-119-hr-1234", label: "H.R. 1234" };
    expect(highlightItems({ text: TEXT, result: results([err]), related: null })).toEqual([]);
    expect(highlightItems({ text: TEXT, result: { state: "offline", found: ["H.R. 1234"] }, related: null })).toEqual([]);
    expect(highlightItems({ text: TEXT, result: { state: "empty" }, related: null })).toEqual([]);
  });

  it("a phrase that is not in the normalised text is dropped", () => {
    expect(highlightItems({ text: TEXT, result: results([card("H.R. 9999", null)]), related: null })).toEqual([]);
  });

  it("matches across the text's line breaks and odd spaces", () => {
    expect(highlightItems({ text: "see H.R. \n1234 now", result: results([card("H.R. 1234", null)]), related: null })).toEqual([{ kind: "bill", text: "H.R. 1234" }]);
  });

  it("duplicates are merged", () => {
    const two = results([card("H.R. 1234", "Rep. Dana Whitfield"), card("H.R. 1234", "Rep. Dana Whitfield")]);
    expect(highlightItems({ text: TEXT, result: two, related: null })).toHaveLength(2);
  });

  it('a related pick with sponsorName gives "person"; one without gives nothing', () => {
    const related = {
      state: "related", judged: 2, keywords: [], searched: ["us"], failed: [],
      picks: [
        { billId: "a", title: "A", match: "same area", reason: "r", votes: { agree: 2, asked: 2 }, sponsorName: "Rep. Dana Whitfield" },
        { billId: "b", title: "B", match: "same area", reason: "r", votes: { agree: 2, asked: 2 } },
      ],
    } as RelatedResult;
    expect(highlightItems({ text: TEXT, result: { state: "empty" }, related })).toEqual([{ kind: "person", text: "Rep. Dana Whitfield" }]);
  });
});
