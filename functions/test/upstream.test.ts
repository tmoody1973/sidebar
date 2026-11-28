import { describe, expect, it, vi } from "vitest";

const warn = vi.fn();
vi.mock("firebase-functions/logger", () => ({ warn }));
const { getJson } = await import("../src/upstream");

const URL_WITH_KEY = "https://api.congress.gov/v3/member/F000454/sponsored-legislation?format=json&api_key=SECRET-KEY-1";

describe("getJson", () => {
  it("retries once after a timeout or a server error, then succeeds", async () => {
    const fetchJson = vi.fn().mockRejectedValueOnce(new DOMException("timed out", "TimeoutError")).mockResolvedValueOnce({ status: 200, body: { ok: true } });
    expect(await getJson(fetchJson, URL_WITH_KEY)).toEqual({ ok: true });
    expect(fetchJson).toHaveBeenCalledTimes(2);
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
