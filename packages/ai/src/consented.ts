// CONSENTED CLOUD DOOR. The one file that may send article text to a cloud model (CLAUDE.md rule 2, exception (a);
// decisions 015 and 020). It works only with an approval that approveCloudStep minted after the reader's click,
// and only while the reader's AI mode allows the cloud. It never imports the private door.

import { getGenerativeModel, InferenceMode, type TypedSchema } from "firebase/ai";
import { makeReader, type Ask, type Reader } from "./reader";
import { getState } from "./state";

export interface CloudApproval {
  readonly id: string;
  readonly step: "read" | "related";
}

export class CloudNotApprovedError extends Error {
  constructor() {
    super("Cloud reading was not approved for this step. Nothing was sent.");
    this.name = "CloudNotApprovedError";
  }
}

// Calls one approved step may make, mirroring the panel: runPipeline (apps/extension/src/panel/pipeline.ts) asks
// checkCandidates once, then checkTitleFits once per lookup round, at most two rounds; findRelated (panel/related.ts)
// asks findIssues once and judgeRelatedMany up to twice (a related search judges up to two lists of bills).
// apps/extension/test/cloudAllowance.test.ts runs the real pipeline (worst case) and search through this door,
// so a new round without a raised allowance fails there, not for a reader.
// A call past its allowance is refused, so a forgotten approval cannot read a second article.
const ALLOWANCE = {
  read: { checkCandidates: 1, checkTitleFits: 2, findIssues: 0, judgeRelatedMany: 0 },
  related: { checkCandidates: 0, checkTitleFits: 0, findIssues: 1, judgeRelatedMany: 2 },
} as const satisfies Record<CloudApproval["step"], Record<keyof Reader, number>>;

// A later request of a step says what THAT request carried, by the engine's task name (reader.ts): the ledger records what
// each request sent (rule 5), so a step that stops early does not claim text it never sent.
const LATER_ROWS = "Part of the same approved cloud step";
const LATER_BY_TASK = [
  ["Check the official titles fit", "the sentences around each bill number that matched an official record, sent again with that record's official titles and the start of its summary."],
  ["Judge related bills", "the headline and the first 2,500 characters of the article, sent again with the official titles and descriptions of the bills the search found."],
] as const;
function laterText(task: string): string {
  const carried = LATER_BY_TASK.find(([name]) => task.startsWith(name))?.[1];
  return carried ? `${LATER_ROWS}: ${carried}` : `${LATER_ROWS}.`;
}
const ERROR_SENTENCE = " The cloud model returned an error.";

// Live approvals, keyed by the object this file minted: a copy or a hand-made literal is not in here.
// The value (the step, `describes` and the calls used so far) is kept here, out of the UI's reach.
type Entry = { step: CloudApproval["step"]; describes: string; used: Partial<Record<keyof Reader, number>> };
const live = new WeakMap<CloudApproval, Entry>();
// Approvals whose first ledger row (the one carrying `describes`) is written. Kept apart from `live`, so it outlives
// finishCloudStep: a call still in flight when the step is finished writes its row as a later row of the same group.
const firstRowWritten = new WeakSet<CloudApproval>();

/** The only way to mint an approval. `describes` is the ledger's account of the step, in the past tense: what was sent
 *  (the consent card shows the reader the same send as what would be sent). */
export function approveCloudStep(step: CloudApproval["step"], describes: string): CloudApproval {
  const approval: CloudApproval = Object.freeze({ id: crypto.randomUUID(), step });
  live.set(approval, { step, describes, used: {} });
  return approval;
}

/** Revokes the approval: every later ask with it is refused. */
export function finishCloudStep(approval: CloudApproval): void {
  live.delete(approval);
}

// Claimed synchronously before the append, so exactly one row of a group carries `describes`.
function rowText(approval: CloudApproval, describes: string, task: string): string {
  if (firstRowWritten.has(approval)) return laterText(task);
  firstRowWritten.add(approval);
  return describes;
}

function cloudAsk(approval: CloudApproval): Ask {
  return async ({ prompt, schema, task }) => {
    // 1 and 2: refuse before anything is created, sent or written.
    if (!live.has(approval)) throw new CloudNotApprovedError();
    const { describes } = live.get(approval)!;
    const { ai, ledger, config, cloudAllowed } = getState();
    if (!cloudAllowed || !(await cloudAllowed())) throw new CloudNotApprovedError();
    if (!live.has(approval)) throw new CloudNotApprovedError(); // finished while the mode was being read
    // 3: a new model per call, created here and never in initAi.
    const model = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: config.cloudReadModelName, generationConfig: { responseMimeType: "application/json", responseSchema: schema as TypedSchema } },
    });
    const base = { task, door: "private" as const, group: approval.id };
    // 4 and 5: call, then one ledger row. A thrown call may already have left the device: log it as cloud (rule 5).
    let result: Awaited<ReturnType<typeof model.generateContent>>;
    try {
      result = await model.generateContent(prompt);
    } catch (error) {
      // A failed ledger write must not hide the model's error; it is logged and the model's error is thrown.
      await ledger
        .append({ ...base, where: "cloud", sent: `${rowText(approval, describes, task)}${ERROR_SENTENCE}` })
        .catch((writeError: unknown) => console.error("Could not write the ledger row for a failed cloud call", writeError));
      throw error;
    }
    // ponytail: anything but an explicit on-device report counts as cloud; over-reporting the cloud is the safe direction.
    const where = result.response.inferenceSource === "on_device" ? "on-device" : "cloud";
    await ledger.append({ ...base, where, sent: rowText(approval, describes, task) });
    return result.response.text();
  };
}

// Uses one of the approval's calls for `method`, or refuses before any ask. A refused call uses nothing.
function spend(approval: CloudApproval, method: keyof Reader): void {
  const entry = live.get(approval);
  const used = entry?.used[method] ?? 0;
  if (!entry || used >= (ALLOWANCE[entry.step]?.[method] ?? 0)) throw new CloudNotApprovedError();
  live.set(approval, { ...entry, used: { ...entry.used, [method]: used + 1 } });
}

/** The reader engine wired to the cloud for one approved step: one candidate ask, then all bills per fit round.
 *  Methods outside the approval's step, or past its allowance, reject with CloudNotApprovedError. */
export function cloudReader(approval: CloudApproval): Reader {
  const reader = makeReader(cloudAsk(approval), { fitsPerAsk: "all" });
  return {
    checkCandidates: async (input) => (spend(approval, "checkCandidates"), reader.checkCandidates(input)),
    checkTitleFits: async (items) => (spend(approval, "checkTitleFits"), reader.checkTitleFits(items)),
    findIssues: async (input) => (spend(approval, "findIssues"), reader.findIssues(input)),
    judgeRelatedMany: async (input) => (spend(approval, "judgeRelatedMany"), reader.judgeRelatedMany(input)),
  };
}
