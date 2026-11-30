// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AccountProps, DeleteResult } from "../src/settings/account";
import { AccountData } from "../src/settings/AccountData";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const base = (over: Partial<AccountProps> = {}): AccountProps => ({
  user: null,
  signInWithGoogle: vi.fn(),
  signOut: vi.fn(),
  openOnTheWeb: null,
  exportData: async () => '{"ok":true}',
  deleteEverything: async () => ({ kind: "done" }),
  onDeleted: vi.fn(),
  ...over,
});
const NOW = () => new Date(2026, 10, 30, 12);

function stubDownload() {
  const clicks: { download: string }[] = [];
  vi.stubGlobal("URL", { ...URL, createObjectURL: () => "blob:x", revokeObjectURL: () => undefined });
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    clicks.push({ download: this.download });
  };
  return { clicks, restore: () => (HTMLAnchorElement.prototype.click = orig) };
}

describe("AccountData: copy per copy of Sidebar", () => {
  it("website, signed out: the design's line, and the three buttons", () => {
    render(<AccountData scope="website" account={base()} />);
    expect(screen.getByRole("heading", { name: "Account and data" })).toBeTruthy();
    expect(screen.getByText("Using Sidebar without signing in. Sign in to sync your docket across devices.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export my data" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete everything" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  });

  it("website, signed in with Google: says who, offers Sign out next to Delete everything, and no Sign in", () => {
    const signOut = vi.fn();
    render(<AccountData scope="website" account={base({ user: { email: "reader@example.com", hasGoogle: true }, signOut })} />);
    expect(screen.getByText("Signed in as reader@example.com.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign in with Google" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Delete everything" })).toBeTruthy();
  });

  it("extension: no Google sign-in and no Sign out; Open on the web is the primary button, with the explanation", () => {
    const openOnTheWeb = vi.fn();
    render(<AccountData scope="extension" account={base({ signInWithGoogle: null, signOut: null, openOnTheWeb })} />);
    expect(screen.getByText("This extension uses Sidebar without signing in. Sign in with Google on the website.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign in with Google" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open on the web" }));
    expect(openOnTheWeb).toHaveBeenCalledTimes(1);
  });

  it("the buttons are 44 px tall and the danger one is red-outlined", () => {
    render(<AccountData scope="website" account={base()} />);
    for (const name of ["Sign in with Google", "Export my data", "Delete everything"]) expect(screen.getByRole("button", { name }).className).toContain("h-11");
    expect(screen.getByRole("button", { name: "Delete everything" }).className).toContain("border-[#B42318]");
    expect(screen.getByRole("button", { name: "Delete everything" }).className).toContain("text-[#B42318]");
  });
});

describe("Export my data", () => {
  it("prepares the file and downloads sidebar-my-data-YYYY-MM-DD.json", async () => {
    const dl = stubDownload();
    render(<AccountData scope="website" account={base()} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: "Export my data" }));
    await waitFor(() => expect(dl.clicks).toEqual([{ download: "sidebar-my-data-2026-11-30.json" }]));
    dl.restore();
    vi.unstubAllGlobals();
  });

  it("says Preparing your file… while it works", async () => {
    let finish!: (s: string) => void;
    const dl = stubDownload();
    render(<AccountData scope="website" account={base({ exportData: () => new Promise((r) => (finish = r)) })} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: "Export my data" }));
    expect((await screen.findByRole("status")).textContent).toBe("Preparing your file…");
    finish("{}");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(""));
    dl.restore();
    vi.unstubAllGlobals();
  });

  it("says so when the file cannot be prepared, and downloads nothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const dl = stubDownload();
    render(<AccountData scope="website" account={base({ exportData: () => Promise.reject(new Error("offline")) })} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: "Export my data" }));
    expect(await screen.findByText("Could not prepare your file. Nothing was sent.")).toBeTruthy();
    expect(dl.clicks).toEqual([]);
    dl.restore();
    vi.unstubAllGlobals();
  });
});

describe("Delete everything", () => {
  const openDialog = () => {
    fireEvent.click(screen.getByRole("button", { name: "Delete everything" }));
    return screen.findByRole("alertdialog");
  };

  it("asks first, with the website's wording, and Cancel deletes nothing", async () => {
    const deleteEverything = vi.fn(async (): Promise<DeleteResult> => ({ kind: "done" }));
    render(<AccountData scope="website" account={base({ deleteEverything })} />);
    const dialog = await openDialog();
    expect(within(dialog).getByRole("heading", { name: "Delete everything?" })).toBeTruthy();
    expect(within(dialog).getByText("This deletes your saved bills, your topic watches and your Sidebar account, and the settings and privacy ledger this website keeps on this computer. If you opened this website from the extension, the extension uses the same account. This cannot be undone. The privacy ledger is cleared as part of this; if Google asks you to confirm it is you, that one request is recorded. Use Export my data first if you want a copy.")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(deleteEverything).not.toHaveBeenCalled();
  });

  it("the extension's dialog names what the extension keeps", async () => {
    render(<AccountData scope="extension" account={base({ signInWithGoogle: null, signOut: null, openOnTheWeb: vi.fn() })} />);
    const dialog = await openDialog();
    expect(dialog.textContent).toContain("the settings and privacy ledger this extension keeps on this computer");
  });

  it("confirming deletes, then hands over to the host", async () => {
    const onDeleted = vi.fn();
    const deleteEverything = vi.fn(async (): Promise<DeleteResult> => ({ kind: "done" }));
    render(<AccountData scope="website" account={base({ deleteEverything, onDeleted })} />);
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete everything" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(deleteEverything).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ kind: "offline" }, "You are offline. Nothing was deleted."],
    [{ kind: "relogin" }, "Your saved bills, topic watches and this computer's Sidebar data are deleted, apart from one privacy ledger row recording the request to Google to confirm it is you. Google needs that confirmation before the account itself can go: press Delete everything again and confirm when asked."],
    [{ kind: "anonymous-left" }, "Your saved bills, topic watches and this computer's Sidebar data were deleted. An empty anonymous account remains; it holds no data."],
    [{ kind: "failed", stage: "none" }, "Could not delete everything. Nothing was deleted. Try again."],
    [{ kind: "failed", stage: "partial" }, "Could not delete everything. Some of your saved bills and topic watches may already be deleted, and nothing on this computer was changed. Press Delete everything again to finish."],
    [{ kind: "failed", stage: "local" }, "Your saved bills, topic watches and account record are deleted, but the settings and privacy ledger on this computer may not be fully cleared. Press Delete everything again."],
    [{ kind: "failed", stage: "account" }, "Your saved bills, topic watches and this computer's Sidebar data are deleted (if Google was asked to confirm it is you, that one request is still in the privacy ledger), but the account itself could not be deleted. Check your connection, then press Delete everything again."],
  ] as const)("%o is stated in a sentence and the host is not told it is done", async (result, sentence) => {
    const onDeleted = vi.fn();
    render(<AccountData scope="website" account={base({ deleteEverything: async () => result, onDeleted })} />);
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete everything" }));
    expect((await screen.findByRole("alert")).textContent).toBe(sentence);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("a deletion that throws is reported as not knowing how far it got", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<AccountData scope="website" account={base({ deleteEverything: () => Promise.reject(new Error("boom")) })} />);
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete everything" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong, and Sidebar cannot tell how much was deleted. Press Delete everything again.");
  });
});
