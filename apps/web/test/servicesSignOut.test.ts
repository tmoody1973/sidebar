// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

// The real services.signOut, against fake Firebase handles: nothing here can sign out a real account.
const calls: string[] = [];
const append = vi.fn(async (row: { task: string }) => void calls.push(`ledger:${row.task}`));
const ensureSignedIn = vi.fn(async () => (calls.push("ensureSignedIn"), "anon-uid"));
const signOut = vi.fn(async () => void calls.push("signOut"));

vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {},
  linkWithPopup: vi.fn(),
  onAuthStateChanged: vi.fn(),
  signInWithCredential: vi.fn(),
  signOut: (...a: unknown[]) => (signOut as (...x: unknown[]) => unknown)(...a),
  deleteUser: vi.fn(),
  reauthenticateWithPopup: vi.fn(),
}));
vi.mock("firebase/firestore", () => ({ deleteDoc: vi.fn(), doc: vi.fn() }));
vi.mock("@sidebar/ai", () => ({ cloudReason: vi.fn(), getModelStatus: vi.fn(), prepareModel: vi.fn(), summarizeOfficial: vi.fn(), summarizeOfficialHybrid: vi.fn() }));
vi.mock("../src/firebase", () => ({
  auth: { currentUser: { uid: "google-uid" } },
  db: {},
  ledger: { append: (r: { task: string }) => append(r), list: vi.fn(), prune: vi.fn(), clear: vi.fn() },
  ensureSignedIn: () => ensureSignedIn(),
  lookupBill: vi.fn(),
  createWatch: vi.fn(),
  signInWithPass: vi.fn(),
}));
vi.mock("../src/auth", () => ({ consumePass: vi.fn(), hasGoogle: vi.fn(), linkGoogleMessage: vi.fn(), moveIntoGoogleAccount: vi.fn() }));

const { services, SIGNED_OUT, SIGN_OUT_FAILED, SIGNED_OUT_NO_SESSION } = await import("../src/services");

beforeEach(() => {
  calls.length = 0;
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("services.signOut", () => {
  it("writes one ledger row, signs out, starts a fresh anonymous session, and says the Google bills are still there", async () => {
    expect(await services.signOut()).toEqual({ message: SIGNED_OUT, docketChanged: true });
    expect(calls).toEqual(["ledger:Sign out", "signOut", "ensureSignedIn"]);
  });

  it("the sign-out call itself fails: nothing changed, the docket is left alone", async () => {
    signOut.mockRejectedValueOnce(new Error("network"));
    expect(await services.signOut()).toEqual({ message: SIGN_OUT_FAILED, docketChanged: false });
  });

  it("signed out but the new session cannot start: the docket still reloads, and the sentence says what happened", async () => {
    ensureSignedIn.mockRejectedValueOnce(new Error("offline"));
    expect(await services.signOut()).toEqual({ message: SIGNED_OUT_NO_SESSION, docketChanged: true });
    expect(SIGNED_OUT_NO_SESSION).toBe("Signed out. Could not start a new session; check your connection and reload the page.");
  });
});
