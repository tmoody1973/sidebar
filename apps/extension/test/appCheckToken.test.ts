import { describe, expect, it, vi } from "vitest";
import { fetchAppCheckToken, refreshIdToken, TOKEN_URL } from "../src/appCheckToken";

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


describe("refreshIdToken", () => {
  const ok = () => vi.fn(async () => new Response(JSON.stringify({ id_token: "fresh-id", refresh_token: "r2", expires_in: "3600" }), { status: 200 }));

  it("trades the stored refresh token for a fresh sign-in token at Google's token endpoint", async () => {
    const fetchFn = ok();
    expect(await refreshIdToken({ refreshToken: "r1" }, "KEY", fetchFn)).toBe("fresh-id");
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://securetoken.googleapis.com/v1/token?key=KEY");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/x-www-form-urlencoded");
    expect(init.body).toBe("grant_type=refresh_token&refresh_token=r1");
  });

  it("fails at once, sending nothing, when no one is signed in yet", async () => {
    const fetchFn = ok();
    await expect(refreshIdToken(null, "KEY", fetchFn)).rejects.toThrow("Not signed in yet");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("fails clearly when Google refuses the refresh", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 400 }));
    await expect(refreshIdToken({ refreshToken: "r1" }, "KEY", fetchFn)).rejects.toThrow("Sign-in refresh failed (400)");
  });

  it("records the request before it is sent (rule 5)", async () => {
    const order: string[] = [];
    const fetchFn = vi.fn(async () => { order.push("fetch"); return new Response(JSON.stringify({ id_token: "x" }), { status: 200 }); });
    await refreshIdToken({ refreshToken: "r1" }, "KEY", fetchFn, async () => void order.push("log"));
    expect(order).toEqual(["log", "fetch"]);
  });
});
