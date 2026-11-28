import type { Page } from "./pipeline";

// Reads the open tab's text inside the browser. Needs `tabs` + host permissions:
// activeTab does not work from a side-panel button (chrome-extensions skill, rule 12).
export async function readActivePage(): Promise<Page> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error("No active tab");
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      const meta = (selector: string) => document.querySelector<HTMLMetaElement>(selector)?.content ?? undefined;
      const published =
        meta('meta[property="article:published_time"]') ?? meta('meta[name="pubdate"]') ?? meta('meta[name="date"]') ??
        document.querySelector("time[datetime]")?.getAttribute("datetime") ?? undefined;
      const root = (document.querySelector("article") ?? document.body).cloneNode(true) as HTMLElement;
      root.querySelectorAll("script, style, nav, header, footer, aside, form, iframe, noscript").forEach((el) => el.remove());
      const text = root.innerText ?? "";
      const dateline = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},\s+\d{4}\b/.exec(document.body.innerText.slice(0, 3000))?.[0];
      return { title: document.title, text, published, dateline };
    },
  });
  return injection?.result as Page;
}
