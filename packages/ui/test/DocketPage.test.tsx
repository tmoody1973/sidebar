// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DocketPage } from "../src/docket/DocketPage";
import type { DocketEntry } from "../src/docket/data";

afterEach(cleanup);

const entry = (billId: string): DocketEntry => ({ billId, lastSeenActionDate: null, lastSeenActionText: null });
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};
const lookupBill = async () => Promise.reject(new Error("offline"));
const props = { lookupBill, billHref: (id: string) => `/bill/${id}` };

describe("DocketPage loading", () => {
  it("ignores a slower, superseded load", async () => {
    const first = deferred<DocketEntry[]>();
    const second = deferred<DocketEntry[]>();
    const { rerender } = render(<DocketPage {...props} loadEntries={() => first.promise} />);
    rerender(<DocketPage {...props} loadEntries={() => second.promise} />);
    second.resolve([entry("us-119-hr-1"), entry("us-119-s-2")]);
    await screen.findByText("us-119-s-2");
    first.resolve([]);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText("us-119-s-2")).toBeTruthy();
    expect(screen.queryByText("Your docket is empty")).toBeNull();
  });

  it("sets no state when a load settles after unmount", async () => {
    const pending = deferred<DocketEntry[]>();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<DocketPage {...props} loadEntries={() => pending.promise} />);
    unmount();
    pending.resolve([entry("us-119-hr-1")]);
    await new Promise((r) => setTimeout(r, 20));
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
