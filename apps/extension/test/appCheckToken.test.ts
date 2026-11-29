import { describe, expect, it, vi } from "vitest";
import { fetchAppCheckToken, TOKEN_URL } from "../src/appCheckToken";

describe("fetchAppCheckToken", () => {
  it("asks the token function directly with the sign-in token, outside the callable client", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ result: { token: "jwt", expireTimeMillis: 123 } }), { status: 200 }));
    expect(await fetchAppCheckToken(async () => "id-token", fetchFn)).toEqual({ token: "jwt", expireTimeMillis: 123 });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(TOKEN_URL);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer id-token");
    expect(init.body).toBe(JSON.stringify({ data: {} }));
  });

  it("fails clearly when the function refuses", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ error: { status: "RESOURCE_EXHAUSTED" } }), { status: 429 }));
    await expect(fetchAppCheckToken(async () => "id-token", fetchFn)).rejects.toThrow("App Check token unavailable (429)");
  });
});

describe("fetchAppCheckToken: ledger", () => {
  it("records the request before it is sent (rule 5)", async () => {
    const order: string[] = [];
    const fetchFn = vi.fn(async () => { order.push("fetch"); return new Response(JSON.stringify({ result: { token: "jwt", expireTimeMillis: 1 } }), { status: 200 }); });
    await fetchAppCheckToken(async () => "id-token", fetchFn, async () => void order.push("log"));
    expect(order).toEqual(["log", "fetch"]);
  });
});

