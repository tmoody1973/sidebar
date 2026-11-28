import { describe, expect, it, vi } from "vitest";
import { mintSignInPassHandler } from "../src/mintSignInPass";

describe("mintSignInPassHandler", () => {
  it("mints a custom token for the caller's own uid", async () => {
    const createCustomToken = vi.fn(async (uid: string) => `token-for-${uid}`);
    expect(await mintSignInPassHandler("user-1", createCustomToken)).toEqual({ token: "token-for-user-1" });
    expect(createCustomToken).toHaveBeenCalledWith("user-1");
  });

  it("requires sign-in", async () => {
    const createCustomToken = vi.fn();
    await expect(mintSignInPassHandler(undefined, createCustomToken)).rejects.toMatchObject({ code: "unauthenticated" });
    expect(createCustomToken).not.toHaveBeenCalled();
  });
});
