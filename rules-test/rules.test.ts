import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-sidebar",
    firestore: { rules: readFileSync(join(import.meta.dirname, "..", "firestore.rules"), "utf8") },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const u1 = () => env.authenticatedContext("u1").firestore();
const docket = (id = "us-119-hr-1") => ({ billId: id, savedAt: serverTimestamp(), lastSeenActionDate: "2025-07-04", lastSeenActionText: "Became Public Law No: 119-21." });

describe("users/{uid}/docket", () => {
  it("owner can save a bill with exactly the four fields", async () => {
    await assertSucceeds(setDoc(doc(u1(), "users/u1/docket/us-119-hr-1"), docket()));
  });

  it("owner can save with null last-seen fields", async () => {
    await assertSucceeds(setDoc(doc(u1(), "users/u1/docket/wi-2025-ab-50"), { ...docket("wi-2025-ab-50"), lastSeenActionDate: null, lastSeenActionText: null }));
  });

  it("refuses an extra field such as an article title", async () => {
    await assertFails(setDoc(doc(u1(), "users/u1/docket/us-119-hr-1"), { ...docket(), articleTitle: "House passes bill" }));
  });

  it("refuses a missing field", async () => {
    const { lastSeenActionText: _, ...three } = docket();
    await assertFails(setDoc(doc(u1(), "users/u1/docket/us-119-hr-1"), three));
  });

  it("refuses a billId that differs from the document ID", async () => {
    await assertFails(setDoc(doc(u1(), "users/u1/docket/us-119-hr-1"), docket("us-119-hr-2")));
  });

  it.each(["us-119-hr-1; x", "US-119-HR-1", "ca-2025-ab-5"])("refuses the malformed ID %s", async (id) => {
    await assertFails(setDoc(doc(u1(), `users/u1/docket/${id}`), docket(id)));
  });

  it("refuses a client-chosen savedAt", async () => {
    await assertFails(setDoc(doc(u1(), "users/u1/docket/us-119-hr-1"), { ...docket(), savedAt: new Date("2020-01-01") }));
  });

  it("lets the owner update only the last-seen fields", async () => {
    await assertSucceeds(setDoc(doc(u1(), "users/u1/docket/us-119-hr-1"), docket()));
    await assertSucceeds(updateDoc(doc(u1(), "users/u1/docket/us-119-hr-1"), { lastSeenActionDate: "2025-08-01", lastSeenActionText: "x" }));
    await assertFails(updateDoc(doc(u1(), "users/u1/docket/us-119-hr-1"), { billId: "us-119-hr-1", note: "x" }));
  });

  it("lets the owner read and delete", async () => {
    await assertSucceeds(setDoc(doc(u1(), "users/u1/docket/us-119-hr-1"), docket()));
    await assertSucceeds(getDoc(doc(u1(), "users/u1/docket/us-119-hr-1")));
    await assertSucceeds(deleteDoc(doc(u1(), "users/u1/docket/us-119-hr-1")));
  });

  it("keeps another user out", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users/u1/docket/us-119-hr-1"), { billId: "us-119-hr-1" });
    });
    const u2 = env.authenticatedContext("u2").firestore();
    await assertFails(getDoc(doc(u2, "users/u1/docket/us-119-hr-1")));
    await assertFails(setDoc(doc(u2, "users/u1/docket/us-119-hr-2"), docket("us-119-hr-2")));
  });

  it("counts an anonymous user as signed in", async () => {
    const anon = env.authenticatedContext("anon1", { firebase: { sign_in_provider: "anonymous" } } as never).firestore();
    await assertSucceeds(setDoc(doc(anon, "users/anon1/docket/us-119-hr-1"), docket()));
  });
});

describe("users/{uid}", () => {
  it("owner can create with createdAt only", async () => {
    await assertSucceeds(setDoc(doc(u1(), "users/u1"), { createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(u1(), "users/u1"), { createdAt: serverTimestamp(), email: "x@y.z" }));
  });
});

describe("bills/{billId}", () => {
  it("any signed-in user can read; no client can write", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "bills/us-119-hr-1"), { title: "x" });
    });
    await assertSucceeds(getDoc(doc(u1(), "bills/us-119-hr-1")));
    await assertFails(setDoc(doc(u1(), "bills/us-119-hr-1"), { title: "y" }));
  });
});

describe("users/{uid}/topicWatches", () => {
  const watch = { keywords: ["school funding"], where: "both", from: "typed", paused: false, createdAt: new Date("2026-11-30"), lastRunAt: new Date("2026-11-30"), skipped: [] };
  const match = { billId: "us-119-hr-1", title: "A bill", foundAt: new Date("2026-11-30"), dismissed: false };
  const W = "users/u1/topicWatches/w1";
  const M = `${W}/matches/us-119-hr-1`;
  const seed = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), W), watch);
      await setDoc(doc(ctx.firestore(), M), match);
    });
  const u2 = () => env.authenticatedContext("u2").firestore();

  it("the owner reads a watch and its matches", async () => {
    await seed();
    await assertSucceeds(getDoc(doc(u1(), W)));
    await assertSucceeds(getDoc(doc(u1(), M)));
  });

  it("another reader and a signed-out visitor cannot read them", async () => {
    await seed();
    await assertFails(getDoc(doc(u2(), W)));
    await assertFails(getDoc(doc(u2(), M)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), W)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), M)));
  });

  it("another reader cannot pause, dismiss or delete", async () => {
    await seed();
    await assertFails(updateDoc(doc(u2(), W), { paused: true }));
    await assertFails(updateDoc(doc(u2(), M), { dismissed: true }));
    await assertFails(deleteDoc(doc(u2(), W)));
    await assertFails(deleteDoc(doc(u2(), M)));
  });

  it("no client creates a watch or a match", async () => {
    await assertFails(setDoc(doc(u1(), W), watch));
    await assertFails(setDoc(doc(u1(), M), match));
  });

  it("the owner pauses and resumes, and nothing else changes", async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(u1(), W), { paused: true }));
    await assertSucceeds(updateDoc(doc(u1(), W), { paused: false }));
    await assertFails(updateDoc(doc(u1(), W), { keywords: ["other"] }));
    await assertFails(updateDoc(doc(u1(), W), { where: "us" }));
    await assertFails(updateDoc(doc(u1(), W), { lastRunAt: new Date() }));
    await assertFails(updateDoc(doc(u1(), W), { articleTitle: "House passes bill" }));
    await assertFails(updateDoc(doc(u1(), W), { paused: true, keywords: ["other"] }));
    await assertFails(updateDoc(doc(u1(), W), { paused: "yes" }));
  });

  it("the owner dismisses a match for good and cannot change it otherwise", async () => {
    await seed();
    await assertFails(updateDoc(doc(u1(), M), { dismissed: false }));
    await assertFails(updateDoc(doc(u1(), M), { title: "Another" }));
    await assertFails(updateDoc(doc(u1(), M), { dismissed: true, title: "Another" }));
    await assertSucceeds(updateDoc(doc(u1(), M), { dismissed: true }));
    await assertFails(updateDoc(doc(u1(), M), { dismissed: false }));
  });

  it("the owner deletes a match and the watch", async () => {
    await seed();
    await assertSucceeds(deleteDoc(doc(u1(), M)));
    await assertSucceeds(deleteDoc(doc(u1(), W)));
  });

  it("the server-only bill index stays closed", async () => {
    await assertFails(getDoc(doc(u1(), "billIndex/us-119")));
  });
});

describe("everything else", () => {
  it("unauthenticated reads are denied", async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, "bills/us-119-hr-1")));
    await assertFails(getDoc(doc(anon, "users/u1/docket/us-119-hr-1")));
  });

  it("the server-only member bill cache is closed to every client", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "memberBills/F000454-119"), { bills: [], fetchedAt: 1 });
    });
    await assertFails(getDoc(doc(u1(), "memberBills/F000454-119")));
    await assertFails(setDoc(doc(u1(), "memberBills/F000454-119"), { bills: [], fetchedAt: 2 }));
  });

  it("unknown collections are denied", async () => {
    await assertFails(setDoc(doc(u1(), "notes/n1"), { text: "x" }));
    await assertFails(getDoc(doc(u1(), "notes/n1")));
  });
});
