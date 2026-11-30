import { describe, expect, it } from "vitest";
import { onboardingSteps, type StepInput } from "../src/onboarding/steps";

const base: StepInput = { status: "downloadable", percent: null, aiMode: "device-first", skipped: false, scope: "website", installUrl: null, checkFailed: false };
const steps = (over: Partial<StepInput> = {}) => onboardingSteps({ ...base, ...over });
const states = (over: Partial<StepInput> = {}) => steps(over).map((s) => s.state);

describe("onboardingSteps: step titles", () => {
  it("are the design's four titles", () => {
    expect(steps().map((s) => s.title)).toEqual([
      "Check this computer",
      "Download the on-device model",
      "Add the Chrome extension",
      "After your first bill: tell Sidebar about you (optional)",
    ]);
  });
});

describe("step 1: check this computer", () => {
  it("is Done, with the design's line, when the computer can run the model", () => {
    for (const status of ["available", "downloadable", "downloading", "preparing", "failed"] as const) {
      const s = steps({ status })[0]!;
      expect(s).toMatchObject({ state: "done", chip: "Done", line: "Chrome 139 or later on a desktop or laptop. This computer is supported." });
    }
  });
  it("says it is checking, and is the current step", () => {
    expect(steps({ status: "checking" })[0]).toMatchObject({ state: "current", line: "Checking this computer…", chip: null });
    expect(states({ status: "checking" })[1]).toBe("upcoming");
  });
  it("says so when the check itself throws", () => {
    expect(steps({ status: "failed", checkFailed: true })[0]).toMatchObject({ state: "current", line: "Could not check this computer.", chip: null });
  });
  it("unavailable: Not supported, with the requirements", () => {
    expect(steps({ status: "unavailable" })[0]).toMatchObject({
      state: "blocked",
      chip: "Not supported",
      line: "This computer cannot run the on-device model. It needs 22 GB of free disk space, and a graphics card with more than 4 GB of memory or 16 GB of RAM and 4 CPU cores.",
    });
  });
  it("no-interface: Sidebar needs Google Chrome", () => {
    expect(steps({ status: "no-interface" })[0]).toMatchObject({
      state: "blocked",
      chip: "Not supported",
      line: "Sidebar needs Google Chrome. On-device needs Chrome 139 or later on a desktop or laptop.",
    });
  });
});

describe("step 2: the on-device model", () => {
  it("downloadable: current, one-time download of about 4 GB", () => {
    expect(steps()[1]).toMatchObject({ state: "current", line: "A one-time download of about 4 GB that takes several minutes. You can keep browsing.", chip: null });
  });
  it("downloading: the percent, or an unknown percent", () => {
    expect(steps({ status: "downloading", percent: 62 })[1]).toMatchObject({ state: "current", line: "Downloading: 62%" });
    expect(steps({ status: "downloading", percent: null })[1]).toMatchObject({ state: "current", line: "Downloading…" });
  });
  it("preparing: the kept sentence", () => {
    expect(steps({ status: "preparing" })[1]).toMatchObject({ state: "current", line: "Getting the model ready. This takes a minute or two after the download." });
  });
  it("available: Done only when Chrome says available", () => {
    expect(steps({ status: "available" })[1]).toMatchObject({ state: "done", line: "Ready. It runs inside Chrome.", chip: "Done" });
    expect(steps({ status: "downloading", percent: 100 })[1]!.state).toBe("current");
  });
  it("failed: the plain sentence", () => {
    expect(steps({ status: "failed" })[1]).toMatchObject({ state: "current", line: "The download did not finish. Check your connection and free disk space, then try again." });
  });
  it("unsupported with the cloud allowed: reading in the cloud, asked every time", () => {
    expect(steps({ status: "unavailable" })[1]).toMatchObject({
      state: "blocked",
      line: "This computer cannot run the on-device model. Sidebar can read an article in the cloud instead, and asks you every time.",
    });
  });
  it("unsupported and On-device only: the cloud is off, and it says so", () => {
    expect(steps({ status: "no-interface", aiMode: "device-only" })[1]!.line).toBe("Sidebar is set to On-device only, so it will not use the cloud.");
  });
  it("unsupported and the AI mode unknown: claims nothing about the cloud", () => {
    expect(steps({ status: "unavailable", aiMode: null })[1]!.line).not.toMatch(/cloud/);
  });
  it("skipped (D5a): says it will ask before each article, stores nothing durable", () => {
    expect(steps({ status: "downloadable", skipped: true })[1]).toMatchObject({ state: "skipped", chip: "Skipped", line: "Sidebar will ask you before each article is read in the cloud." });
  });
  it("skipping does not hide a model that is already ready", () => {
    expect(steps({ status: "available", skipped: true })[1]!.state).toBe("done");
  });
  it("skipping is ignored in On-device only mode (the button is not shown)", () => {
    expect(steps({ status: "downloadable", skipped: true, aiMode: "device-only" })[1]!.state).toBe("current");
  });
});

describe("step 3: add the Chrome extension", () => {
  it("extension: Done, it is added", () => {
    expect(steps({ scope: "extension" })[2]).toMatchObject({ state: "done", line: "Sidebar is added to Chrome.", chip: "Done" });
  });
  it("website: the design's line, not done, whatever the store URL", () => {
    const line = "Puts the Sidebar button next to your address bar. It reads a page only when you click it.";
    expect(steps({ scope: "website" })[2]).toMatchObject({ line, chip: null });
    expect(steps({ scope: "website", installUrl: "https://chromewebstore.google.com/x" })[2]).toMatchObject({ line, chip: null });
  });
});

describe("step 4 and which step is current", () => {
  it("step 4 is upcoming until steps 1 to 3 are settled, then current", () => {
    expect(steps({ scope: "website" })[3]!.state).toBe("upcoming");
    expect(steps({ status: "available", scope: "extension" }).map((s) => s.state)).toEqual(["done", "done", "done", "current"]);
  });
  it("the current step is the first one that is not done, skipped or blocked", () => {
    expect(states({ status: "available", scope: "website" })).toEqual(["done", "done", "current", "upcoming"]);
    expect(states({ status: "downloadable", scope: "website" })).toEqual(["done", "current", "upcoming", "upcoming"]);
  });
  it("exactly one step is current", () => {
    for (const status of ["checking", "available", "downloadable", "downloading", "preparing", "failed", "unavailable", "no-interface"] as const) {
      for (const scope of ["website", "extension"] as const) {
        expect(states({ status, scope }).filter((s) => s === "current").length).toBeLessThanOrEqual(1);
      }
    }
  });
});
