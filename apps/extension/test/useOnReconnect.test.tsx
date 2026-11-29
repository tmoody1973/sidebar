// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useOnReconnect } from "../src/panel/useOnReconnect";

const goOnline = () => window.dispatchEvent(new Event("online"));

describe("useOnReconnect", () => {
  it("runs once per online event while active", () => {
    const run = vi.fn();
    renderHook(() => useOnReconnect(true, run));
    goOnline();
    expect(run).toHaveBeenCalledTimes(1);
    goOnline();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("does nothing while inactive", () => {
    const run = vi.fn();
    renderHook(() => useOnReconnect(false, run));
    goOnline();
    expect(run).not.toHaveBeenCalled();
  });

  it("stops after unmount", () => {
    const run = vi.fn();
    const { unmount } = renderHook(() => useOnReconnect(true, run));
    unmount();
    goOnline();
    expect(run).not.toHaveBeenCalled();
  });

  it("stops when active turns false", () => {
    const run = vi.fn();
    const { rerender } = renderHook(({ active }) => useOnReconnect(active, run), { initialProps: { active: true } });
    rerender({ active: false });
    goOnline();
    expect(run).not.toHaveBeenCalled();
  });

  it("calls the latest run function", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ run }) => useOnReconnect(true, run), { initialProps: { run: first } });
    rerender({ run: second });
    goOnline();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
