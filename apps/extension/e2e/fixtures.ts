import { chromium, test as base, type BrowserContext, type Page, type Worker } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DIST = fileURLToPath(new URL("../dist", import.meta.url));
const PAGES = fileURLToPath(new URL("./pages/", import.meta.url));
const ARTICLES = fileURLToPath(new URL("../test/fixtures/articles/", import.meta.url));
export const ORIGIN = "https://news.test";

// A page of about 300,000 characters, built here so no large file sits in the repository.
function longPage(): string {
  const words = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ";
  const para = `${(words.repeat(3)).trim()}.`;
  const count = Math.floor(300_000 / para.length);
  const paras = Array.from({ length: count }, (_, i) => (i === 10 ? `${para} Debate turned to H.R. 1234 and Rep. Dana Whitfield.` : i === Math.floor(count / 2) ? `${para} Later H.R. 1234 returned.` : para));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Long</title></head><body><article>${paras.map((p) => `<p>${p}</p>`).join("")}</article></body></html>`;
}

function pageHtml(name: string): string | null {
  if (name === "long") return longPage();
  for (const dir of [PAGES, ARTICLES]) {
    try {
      return readFileSync(`${dir}${name}.html`, "utf8");
    } catch {
      /* try the next folder */
    }
  }
  return null;
}

export interface Fixtures {
  context: BrowserContext;
  extensionId: string;
  serviceWorker: Worker;
  /** Opens https://news.test/<name> from e2e/pages (or the saved article fixtures) in a new tab. */
  openPage: (name: string) => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  // Extensions load only in a persistent context; channel "chromium" is the new headless mode that supports them.
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext("", { channel: "chromium", args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`] });
    await context.route(`${ORIGIN}/**`, async (route) => {
      const name = new URL(route.request().url()).pathname.replace(/^\//, "").replace(/\.html$/, "") || "index";
      const html = pageHtml(name);
      if (html === null) return route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
      return route.fulfill({ contentType: "text/html", body: html });
    });
    await use(context);
    await context.close();
  },
  serviceWorker: async ({ context }, use) => {
    const [existing] = context.serviceWorkers();
    await use(existing ?? (await context.waitForEvent("serviceworker")));
  },
  extensionId: async ({ serviceWorker }, use) => {
    await use(serviceWorker.url().split("/")[2]!);
  },
  openPage: async ({ context }, use) => {
    await use(async (name) => {
      const page = await context.newPage();
      await page.goto(`${ORIGIN}/${name}`);
      return page;
    });
  },
});

export { expect } from "@playwright/test";
