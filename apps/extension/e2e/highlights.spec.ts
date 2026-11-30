// Real browser, real extension (dist/), saved and mock pages. Headless. Nothing leaves the computer: pages come from
// route interception (fixtures.ts), and the side-panel tab has every outside request aborted.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Page, Worker } from "@playwright/test";
import { expect, ORIGIN, test } from "./fixtures";

const QA = fileURLToPath(new URL("../../../docs/qa/2026-11-30/", import.meta.url));
const CLIP = { x: 0, y: 0, width: 820, height: 600 };

type Kind = "bill" | "person" | "idea-device" | "idea-cloud";
type Item = { kind: Kind; text: string };
type Painted = { counts: Record<Kind, number>; ms: number };
const MAIN_ITEMS: Item[] = [
  { kind: "bill", text: "H.R. 1234" },
  { kind: "person", text: "Rep. Dana Whitfield" },
];
const IDEA_ITEMS = (kind: Kind): Item[] => [
  { kind, text: "require 60 days' notice before a rent increase" },
  { kind, text: "cities should be allowed to set their own rent rules" },
  { kind, text: "tax credits for owners who keep rents below market" },
];

// The same three calls src/highlightTab.ts makes, from the service worker, into the document that was read.
const documentTarget = (sw: Worker, name: string) =>
  sw.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url });
    const [probe] = await chrome.scripting.executeScript({ target: { tabId: tab!.id! }, func: () => 1 });
    return { tabId: tab!.id!, documentId: probe!.documentId! };
  }, `${ORIGIN}/${name}`);

async function show(sw: Worker, name: string, items: Item[]): Promise<Painted> {
  const target = await documentTarget(sw, name);
  return sw.evaluate(
    async ({ target, items }) => {
      const scope = { tabId: target.tabId, documentIds: [target.documentId] };
      await chrome.scripting.insertCSS({ target: scope, files: ["highlight.css"] });
      await chrome.scripting.executeScript({ target: scope, files: ["highlight.js"] });
      const [painted] = await chrome.scripting.executeScript({
        target: scope,
        func: (list: unknown) => (globalThis as unknown as { sidebarHighlight: { paint: (l: unknown) => unknown } }).sidebarHighlight.paint(list),
        args: [items],
      });
      return painted!.result as Painted;
    },
    { target, items },
  );
}

async function clear(sw: Worker, name: string): Promise<void> {
  const target = await documentTarget(sw, name);
  await sw.evaluate(async (target) => {
    const scope = { tabId: target.tabId, documentIds: [target.documentId] };
    await chrome.scripting.executeScript({ target: scope, func: () => (globalThis as unknown as { sidebarHighlight: { clear: () => void } }).sidebarHighlight.clear() });
    await chrome.scripting.removeCSS({ target: scope, files: ["highlight.css"] });
  }, target);
}

const registered = (page: Page) => page.evaluate(() => [...CSS.highlights.keys()]);
const save = (page: Page, file: string) => {
  mkdirSync(QA, { recursive: true });
  return page.screenshot({ path: `${QA}${file}`, clip: CLIP });
};

test.describe("in-article highlights", () => {
  test("paints the Main mockup's bill and lawmaker, and clearing restores the page exactly", async ({ serviceWorker, openPage }) => {
    const page = await openPage("mockup-main");
    const before = await page.screenshot({ clip: CLIP });
    const result = await show(serviceWorker, "mockup-main", MAIN_ITEMS);
    expect(result.counts).toMatchObject({ bill: 1, person: 1 });
    const painted = await save(page, "0e-main.png");
    expect(painted.equals(before)).toBe(false);
    await clear(serviceWorker, "mockup-main");
    // The repaint after clearing can land a frame late on a busy machine: poll until the pixels match.
    await expect.poll(async () => (await page.screenshot({ clip: CLIP })).equals(before), { timeout: 5000 }).toBe(true);
    expect(await registered(page)).toEqual([]);
  });

  test("paints the ExtIssue mockup's three policy ideas (green) and the cloud kind (amber)", async ({ serviceWorker, openPage }) => {
    const page = await openPage("mockup-extissue");
    expect((await show(serviceWorker, "mockup-extissue", IDEA_ITEMS("idea-device"))).counts["idea-device"]).toBe(3);
    await save(page, "0e-extissue.png");
    await clear(serviceWorker, "mockup-extissue");
    expect((await show(serviceWorker, "mockup-extissue", IDEA_ITEMS("idea-cloud"))).counts["idea-cloud"]).toBe(3);
    await save(page, "0e-extissue-cloud.png");
  });

  test("saves the mockups as designed, for the side-by-side comparison", async ({ openPage }) => {
    await save(await openPage("design-main"), "0e-design-main.png");
    await save(await openPage("design-extissue"), "0e-design-extissue.png");
  });

  test("the page's DOM is byte-identical before paint, after paint and after clear (mock and saved test-set pages)", async ({ serviceWorker, openPage }) => {
    const cases: [string, Item[]][] = [
      ["mockup-main", MAIN_ITEMS],
      ["roll-call-s-1837", [{ kind: "bill", text: "S 1837" }]],
      ["wisconsin-watch-ab840-sb969", [{ kind: "bill", text: "Assembly Bill 840" }, { kind: "bill", text: "Senate Bill 969" }]],
      ["wpr-ab446", [{ kind: "bill", text: "Assembly Bill 446" }]],
      ["the-hill-h-r-5408", [{ kind: "bill", text: "H.R. 5408" }]],
      ["wisconsin-examiner-five-bills", ["AB 38", "AB 461", "AB 377", "AB 457", "AB 226"].map((text): Item => ({ kind: "bill", text }))],
    ];
    for (const [name, items] of cases) {
      const page = await openPage(name);
      const html = () => page.evaluate(() => document.documentElement.outerHTML);
      const requests: string[] = [];
      page.on("request", (r) => requests.push(r.url()));
      const before = await html();
      const { counts } = await show(serviceWorker, name, items);
      expect(counts.bill + counts.person, `${name} painted something`).toBeGreaterThan(0);
      expect(await html(), `${name} after paint`).toBe(before);
      await clear(serviceWorker, name);
      expect(await html(), `${name} after clear`).toBe(before);
      expect(requests, `${name}: nothing requested during paint and clear`).toEqual([]);
      await page.close();
    }
  });

  test("never paints nav, aside, iframe or shadow-root text, and counts only visible marks", async ({ serviceWorker, openPage }) => {
    const page = await openPage("synthetic-edge");
    const excluded = ["H.R. 5555", "H.R. 6666", "H.R. 7777", "H.R. 8888", "H.R. 9999", "H.R. 99"].map((text): Item => ({ kind: "bill", text }));
    expect((await show(serviceWorker, "synthetic-edge", excluded)).counts.bill).toBe(0);
    // The hidden duplicate of H.R. 1234 is found but not counted; the real one (split by a link) is.
    expect((await show(serviceWorker, "synthetic-edge", [{ kind: "bill", text: "H.R. 1234" }])).counts.bill).toBe(1);
    expect((await show(serviceWorker, "synthetic-edge", [{ kind: "bill", text: "H.R. 77" }, { kind: "bill", text: "S. 456" }])).counts.bill).toBe(2);
    await page.close();
  });

  test("a link inside a highlight still navigates", async ({ serviceWorker, openPage }) => {
    const page = await openPage("mockup-main");
    expect((await show(serviceWorker, "mockup-main", [{ kind: "bill", text: "a related story" }])).counts.bill).toBe(1);
    await page.getByRole("link", { name: "a related story" }).click();
    await expect(page).toHaveURL(`${ORIGIN}/next`);
  });

  test("a reload removes every highlight", async ({ serviceWorker, openPage }) => {
    const page = await openPage("mockup-main");
    await show(serviceWorker, "mockup-main", MAIN_ITEMS);
    expect(await registered(page)).toEqual(["sidebar-bill", "sidebar-person"]);
    await page.reload();
    expect(await registered(page)).toEqual([]);
  });

  test("closing the side panel clears the highlights in the read tab within 2 s", async ({ context, serviceWorker, extensionId, openPage }) => {
    const page = await openPage("mockup-main");
    await show(serviceWorker, "mockup-main", MAIN_ITEMS);
    const panel = await context.newPage();
    // The panel's own start-up would reach for Firebase; here every outside request is refused.
    await panel.route((url) => url.protocol !== "chrome-extension:", (route) => route.abort());
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await panel.getByRole("button", { name: "View privacy ledger" }).waitFor();
    // What the panel does on its own (unit-tested in useHighlights.test.tsx): a port named with its id, and its tab recorded under that id.
    await panel.evaluate(() => void chrome.runtime.connect({ name: "sidebar-panel:E2E" }));
    const target = await documentTarget(serviceWorker, "mockup-main");
    await serviceWorker.evaluate((t) => chrome.storage.session.set({ "highlightTarget:E2E": t }), target);
    expect(await registered(page)).not.toEqual([]);
    await panel.close();
    await expect.poll(() => registered(page), { timeout: 2000 }).toEqual([]);
  });

  test("a 300,000-character page paints in under 250 ms", async ({ serviceWorker, openPage }) => {
    await openPage("long");
    const { counts, ms } = await show(serviceWorker, "long", [{ kind: "bill", text: "H.R. 1234" }, { kind: "person", text: "Rep. Dana Whitfield" }]);
    expect(counts.bill).toBe(2);
    expect(counts.person).toBe(1);
    expect(ms).toBeLessThan(250);
  });

  test("on a dark site the marked text keeps #101828 on #E3ECFF", async ({ serviceWorker, openPage }) => {
    const page = await openPage("dark");
    await show(serviceWorker, "dark", MAIN_ITEMS);
    const style = await page.evaluate(() => {
      const el = document.querySelector("article p")!;
      const s = getComputedStyle(el, "::highlight(sidebar-bill)");
      return { color: s.color, background: s.backgroundColor };
    });
    expect(style).toEqual({ color: "rgb(16, 24, 40)", background: "rgb(227, 236, 255)" });
    await save(page, "0e-dark.png");
  });

  test("in forced-colours mode the marks use the system Mark colours (screenshot saved)", async ({ serviceWorker, openPage }) => {
    const page = await openPage("mockup-main");
    await page.emulateMedia({ forcedColors: "active" });
    expect((await show(serviceWorker, "mockup-main", MAIN_ITEMS)).counts).toMatchObject({ bill: 1, person: 1 });
    await save(page, "0e-forced-colors.png");
  });

  test("a page that replaces the article after paint: no error, and the result the panel holds is unchanged", async ({ serviceWorker, openPage }) => {
    const page = await openPage("replaced");
    const errors: Error[] = [];
    page.on("pageerror", (e) => errors.push(e));
    const { counts } = await show(serviceWorker, "replaced", MAIN_ITEMS);
    await page.evaluate(() => (window as unknown as { __rerender: () => void }).__rerender());
    expect(counts).toMatchObject({ bill: 1, person: 1 });
    expect(errors).toEqual([]);
    // Painting again on the new nodes works; the old marks never paint on the removed ones.
    expect((await show(serviceWorker, "replaced", MAIN_ITEMS)).counts).toMatchObject({ bill: 1, person: 1 });
  });

  test("a page that cannot be scripted (chrome://version) rejects: paint is never attempted there", async ({ context, serviceWorker }) => {
    const page = await context.newPage();
    await page.goto("chrome://version");
    const message = await serviceWorker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ url: "chrome://version/*" });
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab!.id! }, func: () => 1 });
        return "resolved";
      } catch (error) {
        return String((error as Error).message);
      }
    });
    expect(message).not.toBe("resolved");
    writeFileSync(`${QA}0e-chrome-version-rejection.txt`, `${message}\n`);
  });

  test("what the news site's own scripts can see: the shared highlight registry, not Sidebar's script", async ({ serviceWorker, openPage }) => {
    const page = await openPage("mockup-main");
    await show(serviceWorker, "mockup-main", MAIN_ITEMS);
    const seen = await page.evaluate(() => ({ registry: CSS.highlights.has("sidebar-bill"), sidebarGlobal: typeof (globalThis as Record<string, unknown>).sidebarHighlight }));
    test.info().annotations.push({ type: "page-sees", description: JSON.stringify(seen) });
    // Recorded in the README: the registry is shared across worlds, so a page script can tell Sidebar ran.
    expect(seen).toEqual({ registry: true, sidebarGlobal: "undefined" });
  });
});
