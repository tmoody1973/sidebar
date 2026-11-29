// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useOptimisticSave } from "../src/docket/useOptimisticSave";

describe("useOptimisticSave", () => {
  it("shows Saved at once and keeps it when the write succeeds", async () => {
    let finish: () => void = () => {};
    const write = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useOptimisticSave(write));
    expect(result.current.state).toBe("idle");
    act(() => void result.current.save());
    expect(result.current.state).toBe("saved");
    await act(async () => finish());
    expect(result.current.state).toBe("saved");
    expect(result.current.message).toBe("Saved. Only the bill number was sent.");
  });

  it("rolls back and explains when the write fails", async () => {
    const write = vi.fn(async () => Promise.reject(new Error("permission-denied")));
    const { result } = renderHook(() => useOptimisticSave(write));
    await act(async () => result.current.save());
    expect(result.current.state).toBe("idle");
    expect(result.current.message).toBe("Could not save. Try again.");
  });

  it("starts as saved when the bill is already in the docket", () => {
    const { result } = renderHook(() => useOptimisticSave(vi.fn(), true));
    expect(result.current.state).toBe("saved");
  });
});
