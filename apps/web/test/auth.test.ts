import { describe, expect, it, vi } from "vitest";
import { consumePass, linkGoogleMessage, moveIntoGoogleAccount } from "../src/auth";

describe("consumePass", () => {
  it("signs in once with the pass from the fragment and clears it", async () => {
    const signIn = vi.fn(async () => {});
    const replace = vi.fn();
    const result = await consumePass({ hash: "#pass=abc.def", pathname: "/", search: "" }, replace, signIn);
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(signIn).toHaveBeenCalledWith("abc.def");
    expect(replace).toHaveBeenCalledWith("/");
    expect(result).toEqual({ ok: true });
  });

  it("does nothing without a pass", async () => {
    const signIn = vi.fn();
    expect(await consumePass({ hash: "", pathname: "/", search: "" }, vi.fn(), signIn)).toEqual({ ok: false, message: null });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("explains an expired or bad pass, and still clears the fragment", async () => {
    const replace = vi.fn();
    const result = await consumePass({ hash: "#pass=old", pathname: "/bill/us-119-hr-1", search: "" }, replace, vi.fn(async () => Promise.reject(new Error("auth/invalid-custom-token"))));
    expect(result).toEqual({ ok: false, message: "This link has expired. Open your docket from the extension again." });
    expect(replace).toHaveBeenCalledWith("/bill/us-119-hr-1");
  });
});

describe("linkGoogleMessage", () => {
  it("has no special message for credential-already-in-use any more (the site signs in instead)", () => {
    expect(linkGoogleMessage({ code: "auth/credential-already-in-use" })).toBe("Could not sign in with Google. Try again.");
  });
  it("stays quiet when the user closes the popup", () => {
    expect(linkGoogleMessage({ code: "auth/popup-closed-by-user" })).toBeNull();
  });
  it("gives a plain fallback", () => {
    expect(linkGoogleMessage(new Error("x"))).toBe("Could not sign in with Google. Try again.");
  });
});

describe("hasGoogle", () => {
  it("is false for a pass sign-in, which Firebase does not mark as anonymous", async () => {
    const { hasGoogle } = await import("../src/auth");
    expect(hasGoogle({ isAnonymous: false, providerData: [] })).toBe(false);
  });
  it("is true once Google is linked", async () => {
    const { hasGoogle } = await import("../src/auth");
    expect(hasGoogle({ isAnonymous: false, providerData: [{ providerId: "google.com" }] })).toBe(true);
  });
});

describe("moveIntoGoogleAccount", () => {
  const e = (billId: string) => ({ billId, lastSeenActionDate: "2025-07-04", lastSeenActionText: "x" });
  const make = (over: Partial<Parameters<typeof moveIntoGoogleAccount>[0]> = {}) => {
    const calls: string[] = [];
    const deps = {
      listTemp: vi.fn(async () => { calls.push("listTemp"); return [e("us-119-hr-1"), e("us-119-s-2"), e("us-119-hr-3")]; }),
      signIn: vi.fn(async () => { calls.push("signIn"); return "g1"; }),
      listGoogle: vi.fn(async () => { calls.push("listGoogle"); return [] as ReturnType<typeof e>[]; }),
      copy: vi.fn(async (_uid: string, entry: ReturnType<typeof e>) => { calls.push(`copy:${entry.billId}`); }),
      ...over,
    };
    return { deps, calls };
  };
  const PREFIX = "Signed in with Google. ";

  it("reads the temporary docket before signing in, then copies into the Google uid", async () => {
    const { deps, calls } = make();
    const result = await moveIntoGoogleAccount(deps);
    expect(calls).toEqual(["listTemp", "signIn", "listGoogle", "copy:us-119-hr-1", "copy:us-119-s-2", "copy:us-119-hr-3"]);
    expect(deps.copy).toHaveBeenCalledWith("g1", e("us-119-hr-1"));
    expect(result).toEqual({ ok: true, message: `${PREFIX}3 saved bills from this browser came with you.` });
  });

  it("uses the singular for one bill", async () => {
    const { deps } = make({ listTemp: vi.fn(async () => [e("us-119-hr-1")]) });
    expect(await moveIntoGoogleAccount(deps)).toEqual({ ok: true, message: `${PREFIX}1 saved bill from this browser came with you.` });
  });

  it("skips bills the Google account already has", async () => {
    const { deps } = make({ listGoogle: vi.fn(async () => [e("us-119-s-2"), e("us-119-hr-3")]) });
    const result = await moveIntoGoogleAccount(deps);
    expect(deps.copy).toHaveBeenCalledTimes(1);
    expect(deps.copy).toHaveBeenCalledWith("g1", e("us-119-hr-1"));
    expect(result).toEqual({ ok: true, message: `${PREFIX}1 saved bill from this browser came with you.` });
  });

  it("says so when nothing needed copying", async () => {
    const none = make({ listTemp: vi.fn(async () => []) });
    expect(await moveIntoGoogleAccount(none.deps)).toEqual({ ok: true, message: `${PREFIX}This is the docket saved with your Google account.` });
    const dupes = make({ listGoogle: vi.fn(async () => [e("us-119-hr-1"), e("us-119-s-2"), e("us-119-hr-3")]) });
    expect(await moveIntoGoogleAccount(dupes.deps)).toEqual({ ok: true, message: `${PREFIX}This is the docket saved with your Google account.` });
    expect(dupes.deps.copy).not.toHaveBeenCalled();
  });

  it("one failed copy does not stop the others, and the message is honest", async () => {
    const { deps } = make({
      copy: vi.fn(async (_uid: string, entry: ReturnType<typeof e>) => { if (entry.billId === "us-119-s-2") throw new Error("denied"); }),
    });
    const result = await moveIntoGoogleAccount(deps);
    expect(deps.copy).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ ok: true, message: `${PREFIX}2 of 3 saved bills from this browser came with you. The others could not be copied.` });
  });

  it("a failed sign-in leaves the reader where they are and copies nothing", async () => {
    const { deps } = make({ signIn: vi.fn(async () => { throw new Error("auth/network"); }) });
    expect(await moveIntoGoogleAccount(deps)).toEqual({ ok: false, message: "Could not sign in with Google. Try again." });
    expect(deps.copy).not.toHaveBeenCalled();
  });

  it("still signs in when the temporary docket cannot be read", async () => {
    const { deps } = make({ listTemp: vi.fn(async () => { throw new Error("offline"); }) });
    const result = await moveIntoGoogleAccount(deps);
    expect(deps.signIn).toHaveBeenCalledTimes(1);
    expect(deps.copy).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: true, message: `${PREFIX}The bills saved in this browser could not be read, so none were copied.` });
  });

  it("when the Google docket cannot be read, still tries every bill", async () => {
    const { deps } = make({ listGoogle: vi.fn(async () => { throw new Error("offline"); }) });
    const result = await moveIntoGoogleAccount(deps);
    expect(deps.copy).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ ok: true, message: `${PREFIX}The bills saved in this browser were added to your Google docket where they were missing.` });
  });

  it("when the Google docket cannot be read and no copy works, says none were copied", async () => {
    const { deps } = make({
      listGoogle: vi.fn(async () => { throw new Error("offline"); }),
      copy: vi.fn(async () => { throw new Error("denied"); }),
    });
    expect(await moveIntoGoogleAccount(deps)).toEqual({ ok: true, message: `${PREFIX}The docket saved with your Google account could not be read, so none of the bills from this browser were copied.` });
  });

  it("with nothing saved here and an unreadable Google docket, uses the normal message", async () => {
    const { deps } = make({ listTemp: vi.fn(async () => []), listGoogle: vi.fn(async () => { throw new Error("offline"); }) });
    expect(await moveIntoGoogleAccount(deps)).toEqual({ ok: true, message: `${PREFIX}This is the docket saved with your Google account.` });
  });

  it("says plainly when every copy failed", async () => {
    const fail = vi.fn(async () => { throw new Error("denied"); });
    expect(await moveIntoGoogleAccount(make({ copy: fail }).deps)).toEqual({ ok: true, message: `${PREFIX}The 3 saved bills from this browser could not be copied.` });
    const one = make({ listTemp: vi.fn(async () => [e("us-119-hr-1")]), copy: fail });
    expect(await moveIntoGoogleAccount(one.deps)).toEqual({ ok: true, message: `${PREFIX}The 1 saved bill from this browser could not be copied.` });
  });

  describe("topic watches (decision W7)", () => {
    const w = (keywords: string[], from: "typed" | "article" = "typed") => ({ keywords, where: "both" as const, from });
    const withWatches = (over: Partial<Parameters<typeof moveIntoGoogleAccount>[0]> = {}) => {
      const calls: string[] = [];
      const base = make({
        listTempWatches: vi.fn(async () => { calls.push("listTempWatches"); return [w(["rent"]), w(["insulin"], "article")]; }),
        recreateWatch: vi.fn(async (watch: ReturnType<typeof w>) => { calls.push(`recreate:${watch.keywords[0]}`); }),
        signIn: vi.fn(async () => { calls.push("signIn"); return "g1"; }),
        ...over,
      });
      return { ...base, calls };
    };

    it("reads this browser's watches before signing in, then recreates each with its words, place and origin", async () => {
      const { deps, calls } = withWatches();
      const result = await moveIntoGoogleAccount(deps);
      expect(calls.indexOf("listTempWatches")).toBeLessThan(calls.indexOf("signIn"));
      expect(deps.recreateWatch).toHaveBeenCalledWith(w(["rent"]));
      expect(deps.recreateWatch).toHaveBeenCalledWith(w(["insulin"], "article"));
      expect(result).toEqual({ ok: true, message: `${PREFIX}3 saved bills from this browser came with you.` });
    });

    it("keeps the docket message and adds one sentence when a watch could not be moved", async () => {
      const { deps } = withWatches({ recreateWatch: vi.fn(async (watch: ReturnType<typeof w>) => { if (watch.keywords[0] === "insulin") throw new Error("denied"); }) });
      expect(await moveIntoGoogleAccount(deps)).toEqual({
        ok: true,
        message: `${PREFIX}3 saved bills from this browser came with you. Your topic watches could not be moved. Create them again on this account.`,
      });
      expect(deps.recreateWatch).toHaveBeenCalledTimes(2);
    });

    it("says the same when this browser's watches could not be read", async () => {
      const { deps } = withWatches({ listTempWatches: vi.fn(async () => { throw new Error("offline"); }) });
      const result = await moveIntoGoogleAccount(deps);
      expect(result.message).toMatch(/Your topic watches could not be moved\. Create them again on this account\.$/);
      expect(deps.recreateWatch).not.toHaveBeenCalled();
    });

    it("does nothing about watches when there are none, or when sign-in fails", async () => {
      const none = withWatches({ listTempWatches: vi.fn(async () => []) });
      expect((await moveIntoGoogleAccount(none.deps)).message).not.toMatch(/topic watches/);
      const failed = withWatches({ signIn: vi.fn(async () => { throw new Error("auth/network"); }) });
      expect((await moveIntoGoogleAccount(failed.deps)).ok).toBe(false);
      expect(failed.deps.recreateWatch).not.toHaveBeenCalled();
    });
  });
});
