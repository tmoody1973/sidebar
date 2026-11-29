import { describe, expect, it, vi } from "vitest";
import { consumePass, linkGoogleMessage } from "../src/auth";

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
  it("says when the Google account already has its own docket", () => {
    expect(linkGoogleMessage({ code: "auth/credential-already-in-use" })).toBe(
      "That Google account already has a Sidebar docket. Your bills here are unchanged; nothing was lost.",
    );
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
