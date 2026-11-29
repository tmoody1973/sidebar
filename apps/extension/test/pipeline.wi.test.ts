import { describe, expect, it, vi } from "vitest";
import { fromOpenStates } from "@sidebar/core";
import { runPipeline } from "../src/panel/pipeline";
import { fixture } from "../../../packages/core/test/load";
import { batched } from "./pipelineFakes";

const NOW = new Date("2026-11-28T12:00:00Z");
const ab50 = fromOpenStates((fixture("openstates-wi-2025-ab50.json") as { results: unknown[] }).results[0], "2026-05-25", NOW);
const text = `Wisconsin lawmakers clashed over Assembly Bill 50, the governor's budget, on Tuesday in Madison. ${"Members of both parties weighed in at length during a long floor session. ".repeat(4)}`;

describe("runPipeline: Wisconsin", () => {
  it("resolves Assembly Bill 50 to wi-2025-ab-50 and marks the session ended", async () => {
    const lookupBill = vi.fn(async (id: string) => {
      if (id === "wi-2025-ab-50") return ab50;
      throw Object.assign(new Error("nf"), { code: "functions/not-found" });
    });
    const result = await runPipeline(
      { title: "Budget fight", text, published: "2025-06-10T09:00:00Z" },
      {
        ...batched({ checkCandidate: vi.fn(async () => ({ isBill: true, jurisdiction: "Wisconsin" as const, congressOrSession: null })), checkTitleFit: vi.fn(async () => ({ fit: "fits" as const, votes: { agree: 2, asked: 2 } })) }),
        lookupBill,
        online: true,
        now: NOW,
      },
    );
    expect(lookupBill).toHaveBeenCalledWith("wi-2025-ab-50");
    expect(result).toMatchObject({ state: "results", cards: [{ kind: "card", record: { billId: "wi-2025-ab-50", sessionEnded: true }, stage: { outcome: "failed" } }] });
  });

  it("retries the previous Wisconsin session (two years back) when the assumed one has no such bill", async () => {
    const lookupBill = vi.fn(async (id: string) => {
      if (id === "wi-2023-ab-50") return { ...ab50, billId: "wi-2023-ab-50", congressOrSession: 2023 };
      throw Object.assign(new Error("nf"), { code: "functions/not-found" });
    });
    await runPipeline(
      { title: "Budget fight", text, published: "2025-06-10T09:00:00Z" },
      { ...batched({ checkCandidate: vi.fn(async () => ({ isBill: true, jurisdiction: "Wisconsin" as const, congressOrSession: null })), checkTitleFit: vi.fn(async () => ({ fit: "fits" as const, votes: { agree: 2, asked: 2 } })) }), lookupBill, online: true, now: NOW },
    );
    expect(lookupBill.mock.calls.map((c) => c[0])).toEqual(["wi-2025-ab-50", "wi-2023-ab-50"]);
  });
});

describe("runPipeline: uncertain 'Senate Bill N'", () => {
  it("looks up the federal Senate bill when the on-device check says US", async () => {
    const lookupBill = vi.fn(async (_id: string): Promise<never> => Promise.reject(Object.assign(new Error("nf"), { code: "functions/not-found" })));
    await runPipeline(
      { title: "Senate", text: `The Senate approved Senate Bill 761 by a wide margin in Washington. ${"Members spoke for hours about the measure and its cost. ".repeat(4)}`, published: "2026-03-02T09:00:00Z" },
      { ...batched({ checkCandidate: vi.fn(async () => ({ isBill: true, jurisdiction: "US" as const, congressOrSession: null })), checkTitleFit: vi.fn(async () => ({ fit: "fits" as const, votes: { agree: 2, asked: 2 } })) }), lookupBill, online: true, now: NOW },
    );
    expect(lookupBill.mock.calls[0]?.[0]).toBe("us-119-s-761");
  });
});
