import { useState } from "react";
import { checkCandidates, checkTitleFits, cloudReader, CloudNotApprovedError, findIssues, judgeRelatedMany, type CloudApproval } from "@sidebar/ai";
import { ledger, lookupBill, searchRelated } from "../firebase";
import { mergeArticle, refreshArticle, rowsFor, sentNothing, startArticle, type ArticleKey, type ArticleRows } from "./articleRows";
import type { PipelineDeps } from "./pipeline";
import type { RelatedDeps } from "./related";

// The one way the panel does anything for an article that can send something (decisions 015, 020; CLAUDE.md rules 2 and 5).
// The rule it keeps: for the article on screen, nothing shown may claim less than this panel sent for it since it opened.
// It holds because of how this file is built, not because each path remembers to record:
// - the model calls and the two requests that carry a bill number or search words are imported here and nowhere else
//   in the panel, so work can only send with the tools runForArticle hands it;
// - runForArticle records in a `finally`, so no way out of the work (a result, an early return, a throw) skips it;
// - the caller gets the work's result, or its error, only after the record, so what it then shows is never ahead of the rows;
// - only this file can change an article's rows (the state setter never leaves it).
// A test in App.test.tsx checks these on the source.

/** What a piece of work may send with: the four model calls, the bill lookup and the related-bill search. */
export type Tools = Pick<PipelineDeps, "checkCandidates" | "checkTitleFits" | "lookupBill"> & Pick<RelatedDeps, "findIssues" | "searchRelated" | "judgeRelatedMany">;
type Reader = ReturnType<typeof cloudReader>;

// The ledger rows this panel wrote, or null when they cannot be read (logged). null always ends in "no claim".
const readRows = () => ledger.mine().catch((error: unknown) => (console.error("Could not read the ledger rows", error), null));

// An approved cloud step's model calls, counted while they may have sent something: every call from the moment it starts,
// less the ones the door refused before sending (CloudNotApprovedError, packages/ai consented.ts). A call that fails any
// other way, or never answers, still counts: its text may have left, and the ledger must then hold a row of the approval.
function counting(reader: Reader, count: (change: 1 | -1) => void): Reader {
  const counted = async <R>(call: () => Promise<R>): Promise<R> => {
    count(1);
    try {
      return await call();
    } catch (error) {
      if (error instanceof CloudNotApprovedError) count(-1);
      throw error;
    }
  };
  return {
    checkCandidates: (input) => counted(() => reader.checkCandidates(input)),
    checkTitleFits: (items) => counted(() => reader.checkTitleFits(items)),
    findIssues: (input) => counted(() => reader.findIssues(input)),
    judgeRelatedMany: (input) => counted(() => reader.judgeRelatedMany(input)),
  };
}

export function useArticleWork() {
  // What this panel has sent for each article since it opened (articleRows.ts).
  const [articles, setArticles] = useState<ArticleRows>(() => new Map());

  /**
   * Runs one piece of work for an article: a read, a related search, or nothing at all (to show where the article stands).
   * `approval`: the reader's approval for this one step; the work's model calls then go to the cloud, and only then.
   * `work` gets its tools here. However it ends, what it sent is recorded before the caller hears of it: the ledger is
   * read and the article's rows are updated (no claim if the ledger cannot be read, or if the approval made a call and
   * the ledger has no row for it). Then the work's result is returned, or its error thrown again.
   */
  const runForArticle = async <T>(key: ArticleKey, approval: CloudApproval | undefined, work: (tools: Tools) => Promise<T>): Promise<T> => {
    const from = Date.now();
    setArticles((all) => startArticle(all, key, from));
    let mayHaveSent = 0;
    try {
      const tools: Tools = approval
        ? // The ledger's search row says the cloud model chose the words when it did.
          { ...counting(cloudReader(approval), (change) => (mayHaveSent += change)), lookupBill, searchRelated: (input) => searchRelated({ ...input, chosenBy: "cloud" }) }
        : { checkCandidates, checkTitleFits, findIssues, judgeRelatedMany, lookupBill, searchRelated };
      return await work(tools);
    } finally {
      const mine = await readRows();
      setArticles((all) => mergeArticle(all, key, mine, { from, ...(approval && mayHaveSent > 0 && { group: approval.id }) }));
    }
  };

  /**
   * A card's summary request finished (BillCard reports it whether it worked or not, and after the card is gone):
   * a cloud summary writes its ledger row after the read, so add it to that card's article, even if the reader has moved on.
   */
  // ponytail: a card's cloud summary is recorded when it settles. While it is on its way the footer does not mention it yet,
  // and if its ledger row could not be written it never will. Upgrade: BillCard reports the start as well, and the article
  // makes no claim until a public-door row written after that start has been read.
  const summarySettled = async (key: ArticleKey): Promise<void> => {
    const mine = await readRows();
    setArticles((all) => refreshArticle(all, key, mine));
  };

  return {
    rowsOf: (key: ArticleKey | null | undefined) => rowsFor(articles, key),
    /** Nothing at all has left the device from this panel, whatever the article: for a screen that is about no article. */
    sentNothing: [...articles.values()].every((entry) => sentNothing(entry.rows)),
    runForArticle,
    summarySettled,
  };
}
