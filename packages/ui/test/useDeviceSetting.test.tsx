// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDeviceSetting } from "../src/settings/useDeviceSetting";
import type { DeviceSettings, SettingsStore } from "../src/settings/store";

afterEach(cleanup);

function fakeStore(over: Partial<SettingsStore> = {}, initial: Partial<DeviceSettings> = {}) {
  const data: Partial<DeviceSettings> = { ...initial };
  const listeners = new Set<() => void>();
  const store: SettingsStore = {
    get: async (k) => (data[k] ?? ({ aiMode: "device-first" } as DeviceSettings)[k as "aiMode"]) as never,
    set: async (k, v) => {
      (data as Record<string, unknown>)[k] = v;
      listeners.forEach((l) => l());
    },
    subscribe: (_k, cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    clear: async () => undefined,
    ...over,
  };
  return { store, data, emit: () => listeners.forEach((l) => l()) };
}

describe("useDeviceSetting", () => {
  it("is null until read, then the stored value", async () => {
    const { store } = fakeStore({}, { aiMode: "device-only" });
    const { result } = renderHook(() => useDeviceSetting(store, "aiMode"));
    expect(result.current.value).toBeNull();
    await waitFor(() => expect(result.current.value).toBe("device-only"));
  });

  it("shows a read failure as null with the note, never a guessed value", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { store } = fakeStore({ get: () => Promise.reject(new Error("blocked")) });
    const { result } = renderHook(() => useDeviceSetting(store, "aiMode"));
    await waitFor(() => expect(result.current.note).toBe("Could not read this setting."));
    expect(result.current.value).toBeNull();
  });

  it("shows a choice once saved; a failed save shows the stored value and the note", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { store } = fakeStore({ set: () => Promise.reject(new Error("quota")) });
    const { result } = renderHook(() => useDeviceSetting(store, "aiMode"));
    await waitFor(() => expect(result.current.value).toBe("device-first"));
    act(() => void result.current.choose("device-only"));
    await waitFor(() => expect(result.current.note).toBe("Could not save this setting. Try again."));
    expect(result.current.value).toBe("device-first");
  });

  it("a read that started before the latest choice cannot put the older value back", async () => {
    let release!: (v: DeviceSettings["aiMode"]) => void;
    let first = true;
    const { store } = fakeStore({
      get: () => (first ? ((first = false), new Promise((r) => (release = r as never))) : Promise.resolve("device-only" as never)),
    });
    const { result } = renderHook(() => useDeviceSetting(store, "aiMode"));
    act(() => void result.current.choose("device-only"));
    await waitFor(() => expect(result.current.value).toBe("device-only"));
    await act(async () => release("device-first"));
    expect(result.current.value).toBe("device-only");
  });

  it("re-reads when another page changes the setting", async () => {
    const { store, data, emit } = fakeStore();
    const { result } = renderHook(() => useDeviceSetting(store, "aiMode"));
    await waitFor(() => expect(result.current.value).toBe("device-first"));
    data.aiMode = "device-only";
    act(() => emit());
    await waitFor(() => expect(result.current.value).toBe("device-only"));
  });
});
