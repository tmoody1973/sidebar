// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LandingPage } from "../src/landing/LandingPage";
import { COVERAGE, EVIDENCE, HERO, HYBRID, SECTIONS } from "../src/landing/copy";

afterEach(cleanup);

const LINKS = {
  appHref: "https://sidebar-law.web.app/app",
  installHref: "#try",
  repoHref: "https://github.com/tmoody1973/sidebar",
  ledgerHref: "/ledger",
};

const page = () => render(<LandingPage {...LINKS} />);

describe("LandingPage", () => {
  it("has one h1, the tagline", () => {
    page();
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.textContent).toBe(HERO.title);
  });

  it("asks its questions as h2s, in order", () => {
    page();
    const h2s = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(h2s).toEqual(SECTIONS.map((s) => s.question));
  });

  it("never skips a heading level", () => {
    const { container } = page();
    const levels = [...container.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) => Number(h.tagName[1]));
    levels.forEach((level, i) => {
      if (i > 0) expect(level - (levels[i - 1] ?? 0)).toBeLessThanOrEqual(1);
    });
  });

  it("has banner, navigation, main and contentinfo landmarks", () => {
    page();
    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "On this page" })).toBeTruthy();
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("contentinfo")).toBeTruthy();
  });

  it("labels every section by its question", () => {
    page();
    for (const s of SECTIONS) expect(screen.getByRole("region", { name: s.question }).id).toBe(s.id);
  });

  it("points the primary and secondary actions at the app and the install steps", () => {
    page();
    const hero = screen.getByRole("heading", { level: 1 }).closest("section")!;
    expect(within(hero).getByRole("link", { name: "Open the app" }).getAttribute("href")).toBe(LINKS.appHref);
    expect(within(hero).getByRole("link", { name: "Install the extension" }).getAttribute("href")).toBe(LINKS.installHref);
  });

  it("links the ledger, the judges' block, the README table and the repo", () => {
    page();
    expect(screen.getByRole("link", { name: "Open the privacy ledger" }).getAttribute("href")).toBe(LINKS.ledgerHref);
    expect(screen.getByRole("link", { name: "For judges" }).getAttribute("href")).toBe("#try");
    expect(screen.getByRole("link", { name: new RegExp(HYBRID.more) }).getAttribute("href")).toBe(`${LINKS.repoHref}#where-firebase-ai-logic-runs`);
    expect(screen.getByRole("link", { name: "Read the code" }).getAttribute("href")).toBe(LINKS.repoHref);
  });

  it("draws the three routes as a labelled figure, each lane in words", () => {
    page();
    const figure = screen.getByRole("figure", { name: /Where each kind of text goes/ });
    for (const what of ["Article text", "Public bill text", "Bill number"]) expect(within(figure).getByText(what)).toBeTruthy();
    expect(within(figure).getByText("Not sent")).toBeTruthy();
  });

  it("names every inference mode Sidebar sets", () => {
    page();
    const table = screen.getByRole("table", { name: /inference mode/i });
    for (const mode of ["ONLY_ON_DEVICE", "PREFER_ON_DEVICE or ONLY_IN_CLOUD", "ONLY_IN_CLOUD"]) {
      expect(within(table).getAllByText(mode).length).toBeGreaterThan(0);
    }
  });

  it("shows the ledger's own wording and its article-text total", () => {
    page();
    const ledger = screen.getByRole("region", { name: SECTIONS[2].question });
    expect(within(ledger).getByText("Article text sent: none.")).toBeTruthy();
    expect(within(ledger).getByText("Public official summary of H.R. 1 (167166 characters)")).toBeTruthy();
  });

  it("links every evidence number to its file in the repo", () => {
    page();
    const evidence = screen.getByRole("region", { name: EVIDENCE.question });
    for (const row of EVIDENCE.rows) {
      const link = within(evidence).getAllByRole("link").find((a) => a.getAttribute("href") === `${LINKS.repoHref}/blob/main/${row.path}`);
      expect(link, row.figure).toBeTruthy();
    }
  });

  it("lists what is not built yet under its own heading", () => {
    page();
    const list = screen.getByRole("list", { name: COVERAGE.notBuiltTitle });
    expect(within(list).getAllByRole("listitem")).toHaveLength(COVERAGE.notBuilt.length);
  });

  it("gives every link a destination and every badge a word", () => {
    const { container } = page();
    for (const a of container.querySelectorAll("a")) expect(a.getAttribute("href")).toBeTruthy();
    for (const b of screen.getAllByText(/^(On-device|Cloud|Lookup)$/)) expect(b.textContent?.trim()).not.toBe("");
  });

  it("loads nothing from another server", () => {
    const { container } = page();
    expect(container.querySelectorAll("img, iframe, script, link, video, audio, object, embed")).toHaveLength(0);
    expect(container.innerHTML).not.toMatch(/url\(\s*["']?https?:/);
  });

  it("names no party and scores no one", () => {
    const { container } = page();
    expect(container.textContent).not.toMatch(/\b(Democrat|Republican|GOP|liberal|conservative)\b/i);
  });
});
