import { describe, expect, it, vi } from "vitest";

const warn = vi.fn();
vi.mock("firebase-functions/logger", () => ({ warn }));
const { getJson, retryAfterMs } = await import("../src/upstream");

const URL_WITH_KEY = "https://api.congress.gov/v3/member/F000454/sponsored-legislation?format=json&api_key=SECRET-KEY-1";

describe("getJson", () => {
  it("retries once after a timeout or a server error, then succeeds", async () => {
    const fetchJson = vi.fn().mockRejectedValueOnce(new DOMException("timed out", "TimeoutError")).mockResolvedValueOnce({ status: 200, body: { ok: true } });
    expect(await getJson(fetchJson, URL_WITH_KEY)).toEqual({ ok: true });
    expect(fetchJson).toHaveBeenCalledTimes(2);
  });

  it("gives the first attempt a shorter timeout when asked, and the retry the full one", async () => {
    const fetchJson = vi.fn().mockRejectedValueOnce(new DOMException("timed out", "TimeoutError")).mockResolvedValueOnce({ status: 200, body: { ok: true } });
    expect(await getJson(fetchJson, URL_WITH_KEY, undefined, { firstAttemptMs: 4000 })).toEqual({ ok: true });
    expect(fetchJson.mock.calls[0]![1]).toMatchObject({ timeoutMs: 4000 });
    expect(fetchJson.mock.calls[1]![1]?.timeoutMs).toBeUndefined();
  });

  it("keeps the full timeout on both attempts by default", async () => {
    const fetchJson = vi.fn().mockRejectedValueOnce(new DOMException("timed out", "TimeoutError")).mockResolvedValueOnce({ status: 200, body: { ok: true } });
    await getJson(fetchJson, URL_WITH_KEY);
    expect(fetchJson.mock.calls.map((c) => c[1]?.timeoutMs)).toEqual([undefined, undefined]);
  });

  it("waits before retrying a 429: the server's Retry-After, capped at 5 s, or 2 s by default", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const run = async (retryAfterMs?: number) => {
      const fetchJson = vi.fn().mockResolvedValueOnce({ status: 429, body: null, retryAfterMs }).mockResolvedValueOnce({ status: 200, body: { ok: true } });
      expect(await getJson(fetchJson, URL_WITH_KEY, undefined, { sleep })).toEqual({ ok: true });
    };
    await run();
    await run(1000);
    await run(30_000);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([2000, 1000, 5000]);
  });

  it("retries a timeout or 5xx at once, without waiting", async () => {
    const sleep = vi.fn(async () => {});
    const fetchJson = vi.fn().mockResolvedValueOnce({ status: 503, body: null }).mockResolvedValueOnce({ status: 200, body: { ok: true } });
    await getJson(fetchJson, URL_WITH_KEY, undefined, { sleep });
    expect(sleep).not.toHaveBeenCalled();
  });

  it("does not retry a 404", async () => {
    const fetchJson = vi.fn(async () => ({ status: 404, body: null }));
    await expect(getJson(fetchJson, URL_WITH_KEY)).rejects.toMatchObject({ code: "not-found" });
    expect(fetchJson).toHaveBeenCalledTimes(1);
  });

  it("logs which source failed, never the key", async () => {
    warn.mockClear();
    const fetchJson = vi.fn(async () => ({ status: 503, body: null }));
    await expect(getJson(fetchJson, URL_WITH_KEY)).rejects.toMatchObject({ code: "unavailable" });
    expect(fetchJson).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(warn.mock.calls)).toContain("api.congress.gov/v3/member/F000454/sponsored-legislation");
    expect(JSON.stringify(warn.mock.calls)).toContain("503");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("SECRET-KEY");
  });
});

describe("retryAfterMs: both forms of the Retry-After header (PR #6 review)", () => {
  const NOW = Date.parse("2026-11-29T18:00:00Z");
  it("reads seconds", () => expect(retryAfterMs("4", NOW)).toBe(4000));
  it("reads an HTTP date", () => expect(retryAfterMs("Sun, 29 Nov 2026 18:00:05 GMT", NOW)).toBe(5000));
  it.each([null, "", "soon", "0", "-3", "Sun, 29 Nov 2026 17:59:00 GMT"])("gives nothing for %s", (h) => expect(retryAfterMs(h, NOW)).toBeUndefined());
});
