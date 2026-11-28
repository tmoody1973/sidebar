import { describe, expect, it } from "vitest";
import { congressForDate, parsePublishDate, resolveDefault, wiSessionForDate } from "../src/dates";

const d = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe("congressForDate", () => {
  it.each([
    ["2025-01-03", 119],
    ["2025-01-02", 118],
    ["2026-11-28", 119],
    ["2023-06-01", 118],
    ["2027-01-03", 120],
  ])("%s -> %i", (iso, congress) => {
    expect(congressForDate(d(iso))).toBe(congress);
  });
});

describe("wiSessionForDate", () => {
  it.each([
    ["2026-03-23", 2025],
    ["2025-02-18", 2025],
    ["2024-05-01", 2023],
  ])("%s -> %i", (iso, session) => {
    expect(wiSessionForDate(d(iso))).toBe(session);
  });
});

describe("parsePublishDate", () => {
  it("reads an ISO timestamp", () => {
    expect(parsePublishDate({ published: "2024-04-10T12:00:00Z" })?.toISOString()).toBe("2024-04-10T12:00:00.000Z");
  });
  it.each(["Nov. 19, 2026", "November 19, 2026", "Nov 19, 2026"])("reads the dateline %s", (dateline) => {
    expect(parsePublishDate({ dateline })?.toISOString().slice(0, 10)).toBe("2026-11-19");
  });
  it("prefers the published meta over the dateline", () => {
    expect(parsePublishDate({ published: "2023-02-01", dateline: "Nov. 19, 2026" })?.getUTCFullYear()).toBe(2023);
  });
  it.each([{}, { published: "yesterday" }, { dateline: "Updated recently" }, { published: "2024-13-45" }])("returns null for %j", (meta) => {
    expect(parsePublishDate(meta)).toBeNull();
  });
});

describe("resolveDefault", () => {
  it("uses today when there is no publish date", () => {
    expect(resolveDefault(null, d("2026-11-28"))).toEqual({ congress: 119, wiSession: 2025, assumed: true });
  });
  it("uses the publish date when there is one", () => {
    expect(resolveDefault(d("2023-07-01"), d("2026-11-28"))).toEqual({ congress: 118, wiSession: 2023, assumed: true });
  });
});
