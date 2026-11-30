import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/highlightTab", () => ({ clearHighlights: vi.fn(async () => undefined) }));

type Listener = (...args: unknown[]) => void;
let onConnect: Listener[];
let disconnects: Listener[];
let installed: Listener[];
let stored: Record<string, unknown>;
const createTab = vi.fn(async () => undefined);
const port = (name: string) => ({ name, onDisconnect: { addListener: (l: Listener) => disconnects.push(l) } });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  onConnect = [];
  disconnects = [];
  installed = [];
  stored = {};
  createTab.mockClear();
  (globalThis as Record<string, unknown>).chrome = {
    sidePanel: { setPanelBehavior: vi.fn(async () => undefined) },
    runtime: {
      onConnect: { addListener: (l: Listener) => onConnect.push(l) },
      onInstalled: { addListener: (l: Listener) => installed.push(l) },
      getURL: (p: string) => `chrome-extension://id/${p}`,
    },
    tabs: { create: createTab },
    storage: { session: { get: vi.fn(async (key: string) => (key in stored ? { [key]: stored[key] } : {})), remove: vi.fn(async (key: string) => void delete stored[key]) } },
  };
  vi.resetModules();
  await import("../src/service-worker");
});
afterEach(() => {
  delete (globalThis as Record<string, unknown>).chrome;
  vi.clearAllMocks();
});

describe("service worker: the panel closing", () => {
  it('port "sidebar-panel" disconnects: it clears the stored tab\'s highlights and forgets the tab', async () => {
    const { clearHighlights } = await import("../src/highlightTab");
    stored["highlightTarget:A"] = { tabId: 7, documentId: "D1" };
    onConnect[0]!(port("sidebar-panel:A"));
    disconnects[0]!();
    await flush();
    expect(clearHighlights).toHaveBeenCalledWith({ tabId: 7, documentId: "D1" });
    expect(stored["highlightTarget:A"]).toBeUndefined();
  });

  it("nothing stored: no call", async () => {
    const { clearHighlights } = await import("../src/highlightTab");
    onConnect[0]!(port("sidebar-panel:A"));
    disconnects[0]!();
    await flush();
    expect(clearHighlights).not.toHaveBeenCalled();
  });

  it("two panels: closing A leaves B's marks", async () => {
    const { clearHighlights } = await import("../src/highlightTab");
    stored["highlightTarget:A"] = { tabId: 7, documentId: "D1" };
    stored["highlightTarget:B"] = { tabId: 9, documentId: "D2" };
    onConnect[0]!(port("sidebar-panel:A"));
    onConnect[0]!(port("sidebar-panel:B"));
    disconnects[0]!();
    await flush();
    expect(clearHighlights).toHaveBeenCalledTimes(1);
    expect(clearHighlights).toHaveBeenCalledWith({ tabId: 7, documentId: "D1" });
    expect(stored["highlightTarget:B"]).toBeDefined();
  });

  it("any other port is ignored", () => {
    onConnect[0]!(port("something-else"));
    expect(disconnects).toHaveLength(0);
  });
});

describe("service worker: install", () => {
  it("opens the setup page once when the extension is installed", () => {
    installed[0]!({ reason: "install" });
    expect(createTab).toHaveBeenCalledTimes(1);
    expect(createTab).toHaveBeenCalledWith({ url: "chrome-extension://id/onboarding.html" });
  });
  it("opens nothing on an update or a browser update", () => {
    installed[0]!({ reason: "update" });
    installed[0]!({ reason: "chrome_update" });
    expect(createTab).not.toHaveBeenCalled();
  });
});
