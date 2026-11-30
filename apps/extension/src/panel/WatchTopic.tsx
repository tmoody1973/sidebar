import { useState } from "react";
import { Button } from "@heroui/react";
import { watchName } from "@sidebar/core";
import type { CreateWatchInput, CreateWatchResult } from "@sidebar/ui";
import type { Place } from "./related";
import { placeNames } from "./RelatedBills";

// The confirm after "Watch this topic": keeps the story's search words (never the headline, address or text) as a topic watch in the
// reader's account, after one card that says exactly what is saved. The same watch the website's Topic watches page lists.
// chosenBy: who picked the words (the cloud model only under the reader's own approval); it goes to the ledger row, not the server.
type Step = "confirm" | "saving" | "failed" | "refused" | "done";

const SECONDARY = "min-h-11 w-full rounded-lg border border-[#D0D5DD] bg-white text-sm font-semibold text-[#101828]";
const OUTLINE = "min-h-11 w-full rounded-lg border border-[#1F4FD8] bg-white text-sm font-semibold text-[#1F4FD8]";
const CARD = "flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-4";
// The server's own words are shown for these two refusals (words it will not take, or a cap): a retry cannot help.
const REFUSAL_CODES = ["functions/invalid-argument", "functions/resource-exhausted"];

export function WatchTopic({ keywords, places, chosenBy, create, watchesHref, onClose }: {
  keywords: string[];
  places: readonly Place[];
  chosenBy: "device" | "cloud";
  create(input: CreateWatchInput, chosenBy: "device" | "cloud"): Promise<CreateWatchResult>;
  watchesHref: string;
  onClose(): void;
}) {
  const [step, setStep] = useState<Step>("confirm");
  const [refusal, setRefusal] = useState("");
  if (keywords.length === 0 || places.length === 0) return null;
  const where = places.length === 2 ? "both" : places[0] === "wi" ? "wi" : "us";

  const save = async () => {
    setStep("saving");
    try {
      await create({ keywords, where, from: "article" }, chosenBy);
      setStep("done");
    } catch (error) {
      const e = error as { code?: unknown; message?: unknown } | null;
      if (typeof e?.code === "string" && REFUSAL_CODES.includes(e.code) && typeof e.message === "string") {
        setRefusal(e.message);
        return setStep("refused");
      }
      console.error("Create watch failed", error);
      setStep("failed");
    }
  };

  if (step === "done") {
    return (
      <p role="status" className={`${CARD} text-sm text-[#344054]`}>
        <span>{`Watching "${watchName(keywords)}". See it in `}</span>
        <a href={watchesHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-[#1F4FD8] underline">
          Topic watches
        </a>
        <span>.</span>
      </p>
    );
  }
  if (step === "refused") {
    return (
      <section className={CARD}>
        <p className="text-sm text-[#344054]">{refusal}</p>
        <Button variant="secondary" onPress={onClose} className={SECONDARY}>Close</Button>
      </section>
    );
  }
  if (step === "failed") {
    return (
      <section className={CARD}>
        <p className="text-sm text-[#344054]">Could not create the watch. Nothing was saved.</p>
        <Button variant="secondary" onPress={() => void save()} className={OUTLINE}>Retry</Button>
        <Button variant="secondary" onPress={onClose} className={SECONDARY}>Cancel</Button>
      </section>
    );
  }
  const body =
    chosenBy === "cloud"
      ? `Keywords chosen by the cloud model from the story will be saved to your account and checked in ${placeNames(places)} for new bills every night: ${keywords.join(", ")}. The article is not saved.`
      : `Sidebar will save these words to your account and check ${placeNames(places)} for new bills every night: ${keywords.join(", ")}. The article is not saved.`;
  return (
    <section className={CARD} aria-labelledby="watch-topic-title">
      <h3 id="watch-topic-title" className="text-[15px] font-semibold">Watch this topic?</h3>
      <p className="text-sm leading-relaxed text-[#344054]">{body}</p>
      <Button variant="primary" isPending={step === "saving"} onPress={() => void save()} className="min-h-11 w-full rounded-lg text-sm font-semibold">
        Create watch
      </Button>
      <Button variant="secondary" isDisabled={step === "saving"} onPress={onClose} className={SECONDARY}>Cancel</Button>
    </section>
  );
}
