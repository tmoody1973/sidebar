import { describe, expect, it, vi } from "vitest";
import { issueAppCheckTokenHandler, type AppCheckDeps } from "../src/issueAppCheckToken";

const NOW = 1_764_000_000_000;
const EXT_APP = "1:356799590352:web:025c69b7efe82b073993d5";

function deps(over: Partial<AppCheckDeps> = {}): AppCheckDeps {
  return {
    appId: EXT_APP,
    createToken: vi.fn(async () => ({ token: "app-check-jwt", ttlMillis: 3_600_000 })),
    allow: () => true,
    now: () => NOW,
    ...over,
  };
}

describe("issueAppCheckTokenHandler", () => {
  it("refuses callers who are not signed in", async () => {
    await expect(issueAppCheckTokenHandler(undefined, deps())).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("issues a one-hour token for the extension's app ID, never one the caller names", async () => {
    const d = deps();
    expect(await issueAppCheckTokenHandler("user-1", d)).toEqual({ token: "app-check-jwt", expireTimeMillis: NOW + 3_600_000 });
    expect(d.createToken).toHaveBeenCalledWith(EXT_APP, { ttlMillis: 3_600_000 });
  });

  it("stops at the daily limit", async () => {
    const d = deps({ allow: () => false });
    await expect(issueAppCheckTokenHandler("user-1", d)).rejects.toMatchObject({ code: "resource-exhausted" });
    expect(d.createToken).not.toHaveBeenCalled();
  });
});
