// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ModelStatus } from "@sidebar/ai";
import { useModelSetup } from "../src/model/useModelSetup";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const quiet = () => vi.spyOn(console, "error").mockImplementation(() => undefined);

function deps(statuses: ModelStatus[], prepare: (cb: (f: number) => void) => Promise<void> = async () => undefined) {
  let i = 0;
  return {
    getStatus: vi.fn(async () => statuses[Math.min(i++, statuses.length - 1)]!),
    prepare: vi.fn(prepare),
  };
}

describe("useModelSetup", () => {
  it("starts checking, then shows what Chrome says", async () => {
    const d = deps(["downloadable"]);
    const { result } = renderHook(() => useModelSetup(d));
    expect(result.current.status).toBe("checking");
    await waitFor(() => expect(result.current.status).toBe("downloadable"));
    expect(result.current.percent).toBeNull();
  });

  it("check() asks again", async () => {
    const d = deps(["unavailable", "available"]);
    const { result } = renderHook(() => useModelSetup(d));
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    act(() => result.current.check());
    await waitFor(() => expect(result.current.status).toBe("available"));
    expect(d.getStatus).toHaveBeenCalledTimes(2);
  });

  it("a status check that throws is reported, not guessed", async () => {
    quiet();
    const d = { getStatus: vi.fn(async () => Promise.reject(new Error("boom"))), prepare: vi.fn() };
    const { result } = renderHook(() => useModelSetup(d));
    await waitFor(() => expect(result.current.checkFailed).toBe(true));
    expect(result.current.status).toBe("failed");
  });

  it("download reports percent, becomes preparing at 100%, and is available only when Chrome says so", async () => {
    let finish!: () => void;
    let report!: (f: number) => void;
    const d = deps(["downloadable", "available"], (cb) => {
      report = cb;
      return new Promise<void>((r) => (finish = r));
    });
    const { result } = renderHook(() => useModelSetup(d));
    await waitFor(() => expect(result.current.status).toBe("downloadable"));
    act(() => result.current.download());
    expect(result.current.status).toBe("downloading");
    expect(result.current.percent).toBeNull();
    act(() => report(0.62));
    expect(result.current.percent).toBe(62);
    act(() => report(1));
    expect(result.current.status).toBe("preparing");
    await act(async () => finish());
    await waitFor(() => expect(result.current.status).toBe("available"));
  });

  it("progress reaching 1 is not Done until availability says available", async () => {
    const d = deps(["downloadable", "downloading"], async (cb) => cb(1));
    const { result } = renderHook(() => useModelSetup(d));
    await waitFor(() => expect(result.current.status).toBe("downloadable"));
    await act(async () => result.current.download());
    await waitFor(() => expect(result.current.status).toBe("downloading"));
    expect(result.current.status).not.toBe("available");
  });

  it("a rejected prepare becomes failed when the model is not there", async () => {
    quiet();
    const d = deps(["downloadable", "downloadable"], () => Promise.reject(new Error("net")));
    const { result } = renderHook(() => useModelSetup(d));
    await waitFor(() => expect(result.current.status).toBe("downloadable"));
    await act(async () => result.current.download());
    await waitFor(() => expect(result.current.status).toBe("failed"));
    expect(result.current.checkFailed).toBe(false);
  });

  it("a rejected prepare is not a failure when the model turned out to be available", async () => {
    quiet();
    const d = deps(["downloadable", "available"], () => Promise.reject(new Error("late")));
    const { result } = renderHook(() => useModelSetup(d));
    await waitFor(() => expect(result.current.status).toBe("downloadable"));
    await act(async () => result.current.download());
    await waitFor(() => expect(result.current.status).toBe("available"));
  });

  describe("reopened mid-download", () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    it("shows downloading with no percent and polls every 3 seconds until available", async () => {
      const d = deps(["downloading", "downloading", "available"]);
      const { result } = renderHook(() => useModelSetup(d));
      await waitFor(() => expect(result.current.status).toBe("downloading"));
      expect(result.current.percent).toBeNull();
      await act(async () => void vi.advanceTimersByTime(3000));
      expect(d.getStatus).toHaveBeenCalledTimes(2);
      await act(async () => void vi.advanceTimersByTime(3000));
      await waitFor(() => expect(result.current.status).toBe("available"));
    });
  });
});
