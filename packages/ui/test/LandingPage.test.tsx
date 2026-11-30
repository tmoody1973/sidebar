// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LandingPage } from "../src/landing/LandingPage";
import { COVERAGE, EVIDENCE, HERO, HOW, HYBRID, SECTIONS, TRY } from "../src/landing/copy";

afterEach(cleanup);

const LINKS = {
  appHref: "https://sidebar-law.web.app/app",
  installHref: "#try",
  repoHref: "https://github.com/tmoody1973/sidebar",
  ledgerHref: "/ledger",
};

const page = () => render(<LandingPage {...LINKS} />);

describe("LandingPage brand lockup", () => {
  it("puts the aria-hidden mark beside the text Sidebar in the header and the footer", () => {
    page();
    for (const region of [screen.getByRole("banner"), screen.getByRole("contentinfo")]) {
      expect(region.textContent).toContain("Sidebar");
      expect(region.querySelector("svg[data-brand-mark]")?.getAttribute("aria-hidden")).toBe("true");
    }
  });
});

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
    expect(screen.getByRole("navigation", { name: "Site links" })).toBeTruthy();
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
    // Article text can reach the cloud too, but only through the reader's yes: both lanes that leave draw the gate.
    expect(within(figure).getAllByText("Your yes")).toHaveLength(2);
    expect(within(figure).queryByText("Not sent")).toBeNull();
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

  it("lists highlights inside the article as built, not as not built yet", () => {
    expect(COVERAGE.built).toContain("Highlights inside the article");
    expect(COVERAGE.notBuilt).not.toContain("Highlights inside the article");
  });

  it("lists topic watches as built, not as not built yet", () => {
    expect(COVERAGE.built).toContain("Topic watches: follow an issue by a few words, checked every night");
    expect(COVERAGE.notBuilt).not.toContain("Topic watches");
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

  it("never says the article cannot leave: it leaves only if the reader approves", () => {
    expect(HERO.sentence).toMatch(/unless you approve sending it to the cloud/);
  });

  it("orders the steps as the pipeline runs: sort in one ask, fetch the record, then vote on the fit", () => {
    const titles = HOW.steps.map((s) => s.title);
    const sort = titles.findIndex((t) => /sorts each number/.test(t));
    const fetch = titles.findIndex((t) => /fetches the official record/.test(t));
    const vote = titles.findIndex((t) => /record fits/.test(t));
    expect(sort).toBeGreaterThan(-1);
    expect(fetch).toBeGreaterThan(sort);
    expect(vote).toBeGreaterThan(fetch);
    expect(HOW.steps[fetch]?.body).toMatch(/Only the bill number is sent in the request\./);
  });

  it("says what the related search sends, and that the article does not leave", () => {
    expect(HOW.related.body).toMatch(/policy areas/);
    expect(HOW.related.body).toMatch(/member ID numbers/);
    expect(HOW.related.body).toMatch(/headline and the article never leave/);
    expect(HOW.related.body).not.toMatch(/\d{1,3},\d{3}/); // no index sizes
  });

  it("tells a judge that the related search asks separately, with the consent card's amounts", () => {
    expect(TRY.noModel.body).toMatch(/first 6,000 characters/);
    expect(TRY.noModel.body).toMatch(/first 2,500 characters/);
  });
});

describe("LandingPage extension install", () => {
  const { version } = JSON.parse(readFileSync(join(__dirname, "../../../apps/extension/public/manifest.json"), "utf8")) as { version: string };
  const block = () => {
    page();
    return screen.getByRole("heading", { name: TRY.extension.title }).parentElement as HTMLElement;
  };

  it("offers the ready-made package named after the manifest version, so a judge needs no build", () => {
    const link = within(block()).getByRole("link", { name: `Download sidebar-extension-${version}.zip` });
    expect(link.getAttribute("href")).toBe(`https://sidebar-law.web.app/download/sidebar-extension-${version}.zip`);
  });

  it("walks the download path: unzip, Load unpacked on the unzipped folder, pin, open a story", () => {
    const steps = within(block()).getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(steps[0]).toMatch(/Unzip/);
    expect(steps[1]).toMatch(/chrome:\/\/extensions.*Developer mode.*Load unpacked.*unzipped folder/);
    expect(steps[2]).toMatch(/Pin Sidebar.*news story.*Sidebar icon/);
    expect(steps.join(" ")).not.toMatch(/apps\/extension\/dist/);
  });

  it("links the full install steps and keeps building from source as the second path", () => {
    const b = block();
    expect(within(b).getByRole("link", { name: "Full install steps" }).getAttribute("href")).toBe("https://sidebar-law.web.app/setup");
    expect(b.textContent).toMatch(/pnpm -F extension build/);
    expect(b.textContent).toMatch(/apps\/extension\/dist/);
  });

  it("keeps the requirements: Chrome 139, a 4 GB model and 22 GB of free disk", () => {
    expect(TRY.extension.needs).toMatch(/Chrome 139/);
    expect(TRY.extension.needs).toMatch(/4 GB/);
    expect(TRY.extension.needs).toMatch(/22 GB/);
  });
});
