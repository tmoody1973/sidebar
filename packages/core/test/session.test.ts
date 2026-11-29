import { describe, expect, it } from "vitest";
import { statedSession } from "../src/session";

describe("statedSession: a Congress or Wisconsin session written in the sentences", () => {
  it.each([
    ["In the 118th Congress, Republicans pushed H.R. 2 through the House.", 118],
    ["designated as H.R. 22 in the 118th Congress, would bar the Department", 118],
    ["It was reintroduced in the 119th Congress as H.R. 2806 in April 2025.", 119],
    ["the 93rd Congress passed it", 93],
  ])("US: %s -> %s", (snippet, n) => expect(statedSession(snippet, "us")).toBe(n));

  it.each([
    ["The bill passed the House in 2023 by a wide margin.", null], // a year is not a Congress
    ["Both the 118th Congress and the 119th Congress took it up.", null], // two different: no guess
    ["the 160th Congress", null], // out of range
  ])("US: %s -> %s", (snippet, n) => expect(statedSession(snippet, "us")).toBe(n));

  it.each([
    ["2025-2026 Wisconsin Legislature Assembly Bill 180 An Act to create", 2025],
    ["In the 2023 legislative session, AB 50 failed.", 2023],
    ["the 2023–24 session", 2023],
    // The Legislature's own citation form (review finding, 2026-11-29).
    ["Lawmakers revived 2023 Assembly Bill 50 this week.", 2023],
    ["2023 Wisconsin Act 12 began as 2023 Assembly Bill 245.", 2023],
    ["The measure, 2021 SB 12, never got a hearing.", 2021],
    ["2023 Senate Joint Resolution 4 passed.", 2023],
  ])("WI: %s -> %s", (snippet, n) => expect(statedSession(snippet, "wi")).toBe(n));

  it.each([
    ["AB 38 would implement an income tax exemption that would sunset in 2028.", null], // a year, no session
    ["the 2026 session", null], // Wisconsin sessions start in odd years
    ["the 2023 session and the 2025 session", null],
  ])("WI: %s -> %s", (snippet, n) => expect(statedSession(snippet, "wi")).toBe(n));
});
