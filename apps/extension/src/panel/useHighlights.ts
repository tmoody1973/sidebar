import { useEffect, useRef, useState } from "react";
import { clearHighlights, showHighlights } from "../highlightTab";
import { ZERO_COUNTS, type PageTarget, type PaintCounts } from "../page/types";
import type { View } from "./App";
import { highlightItems } from "./highlightItems";

const PORT_NAME = "sidebar-panel";
const TARGET_KEY = "highlightTarget";
// One id per open panel (two windows can each have one): the port name and the storage key carry it, so closing one
// panel never clears the other's marks.
const newPanelId = () => crypto.randomUUID();

// chrome.storage.session lets the service worker clear the marks when the panel closes (it has no other way to know:
// sidePanel.onClosed needs Chrome 142, the extension supports 139). Missing in a test stand-in: then nothing is stored.
const remember = (panelId: string, target: PageTarget | null) =>
  (target ? chrome.storage?.session?.set({ [`${TARGET_KEY}:${panelId}`]: target }) : chrome.storage?.session?.remove(`${TARGET_KEY}:${panelId}`))?.catch((error: unknown) => console.error("Could not record the highlighted tab", error));

/**
 * Keeps the marks in the article in step with the panel's view and returns how many are visible, per kind.
 * Paints when a read is done, clears when a new read starts, when the read tab moves on or closes, and (service worker)
 * when the panel closes. Sends nothing; the page is only ever painted in the exact document that was read.
 */
export function useHighlights(view: View): PaintCounts {
  const [panelId] = useState(newPanelId);
  const [counts, setCounts] = useState<PaintCounts>(ZERO_COUNTS);
  const painted = useRef<PageTarget | null>(null); // the document that has our marks now
  const lastKey = useRef<string | null>(null); // what was last painted: target and phrases
  const run = useRef(0); // a newer pass makes an older paint's answer stale

  const forget = () => {
    painted.current = null;
    lastKey.current = null;
    setCounts(ZERO_COUNTS);
    remember(panelId, null);
  };
  const clearOld = () => {
    const old = painted.current;
    run.current += 1;
    forget();
    if (old) void clearHighlights(old);
  };

  useEffect(() => {
    // Any view but a finished read has no marks: a new read, a failed read, or back to idle.
    if (view.kind !== "done") {
      if (painted.current) clearOld();
      return;
    }
    const { page } = view;
    const target = page.scope === "article" ? page.target : undefined;
    const items = target ? highlightItems({ text: page.text, result: view.result, related: view.related?.state === "related" ? view.related : null }) : [];
    if (!target || items.length === 0) {
      if (painted.current) clearOld();
      return;
    }
    const key = JSON.stringify([target, items]);
    if (key === lastKey.current) return;
    // Another document had our marks: take them off before painting here.
    if (painted.current && (painted.current.tabId !== target.tabId || painted.current.documentId !== target.documentId)) clearOld();
    lastKey.current = key;
    painted.current = target;
    const mine = (run.current += 1);
    // Recorded before painting: a panel that closes mid-paint still has its marks cleared by the service worker.
    remember(panelId, target);
    void showHighlights(target, items).then((result) => {
      if (mine !== run.current) return;
      setCounts(result.counts);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clearOld only touches refs and state setters
  }, [view]);

  // The read tab moves on (a new address, a reload) or closes: its marks are gone, so the legend must go too.
  useEffect(() => {
    const onUpdated = (tabId: number, change: { url?: string; status?: string }) => {
      if (tabId === painted.current?.tabId && (change.url !== undefined || change.status === "loading")) clearOld();
    };
    const onRemoved = (tabId: number) => {
      if (tabId === painted.current?.tabId) {
        run.current += 1;
        forget();
      }
    };
    chrome.tabs?.onUpdated?.addListener(onUpdated);
    chrome.tabs?.onRemoved?.addListener(onRemoved);
    return () => {
      chrome.tabs?.onUpdated?.removeListener(onUpdated);
      chrome.tabs?.onRemoved?.removeListener(onRemoved);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers only touch refs and state setters
  }, []);

  // The port tells the service worker when the panel closes. The worker can be stopped and restarted, which drops the
  // port: connect again, so a later close is still noticed.
  useEffect(() => {
    if (!chrome.runtime?.connect) return;
    let port: chrome.runtime.Port | undefined;
    let open = true;
    const connect = () => {
      port = chrome.runtime.connect({ name: `${PORT_NAME}:${panelId}` });
      port.onDisconnect.addListener(() => {
        if (open) connect();
      });
    };
    connect();
    return () => {
      open = false;
      port?.disconnect();
    };
  }, [panelId]);

  return counts;
}
