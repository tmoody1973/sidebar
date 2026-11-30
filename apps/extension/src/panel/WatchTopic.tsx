import { useState } from "react";
import { Button } from "@heroui/react";
import { watchName } from "@sidebar/core";
import type { CreateWatchInput, CreateWatchResult } from "@sidebar/ui";
import type { Place } from "./related";
import { placeNames } from "./RelatedBills";

// "Watch this topic": keeps the story's search words (chosen on this device, never the headline, address or text) as a topic watch
// in the reader's account, after one confirm that says exactly what is saved. The same watch the website's Topic watches page lists.
type Step = "button" | "confirm" | "saving" | "failed" | "done";

const BUTTON = "min-h-11 w-full rounded-lg border border-[#1F4FD8] bg-white text-sm font-semibold text-[#1F4FD8]";
const SECONDARY = "min-h-11 w-full rounded-lg border border-[#D0D5DD] bg-white text-sm font-semibold text-[#101828]";
const CARD = "flex flex-col gap-2 rounded-xl border border-[#E4E7EC] bg-white p-4";

export function WatchTopic({ keywords, places, create, watchesHref }: {
  keywords: string[];
  places: readonly Place[];
  create(input: CreateWatchInput): Promise<CreateWatchResult>;
  watchesHref: string;
}) {
  const [step, setStep] = useState<Step>("button");
  if (keywords.length === 0 || places.length === 0) return null;
  const where = places.length === 2 ? "both" : places[0] === "wi" ? "wi" : "us";

  const save = async () => {
    setStep("saving");
    try {
      await create({ keywords, where, from: "article" });
      setStep("done");
    } catch (error) {
      console.error("Create watch failed", error);
      setStep("failed");
    }
  };

  if (step === "button") {
    return (
      <Button variant="secondary" onPress={() => setStep("confirm")} className={BUTTON}>
        Watch this topic
      </Button>
    );
  }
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
  if (step === "failed") {
    return (
      <section className={CARD}>
        <p className="text-sm text-[#344054]">Could not create the watch. Nothing was saved.</p>
        <Button variant="secondary" onPress={() => void save()} className={BUTTON}>Retry</Button>
        <Button variant="secondary" onPress={() => setStep("button")} className={SECONDARY}>Cancel</Button>
      </section>
    );
  }
  return (
    <section className={CARD} aria-labelledby="watch-topic-title">
      <h3 id="watch-topic-title" className="text-[15px] font-semibold">Watch this topic?</h3>
      <p className="text-sm leading-relaxed text-[#344054]">
        {`Sidebar will save these words to your account and check ${placeNames(places)} for new bills every night: ${keywords.join(", ")}. The article is not saved.`}
      </p>
      <Button variant="primary" isPending={step === "saving"} onPress={() => void save()} className="min-h-11 w-full rounded-lg text-sm font-semibold">
        Create watch
      </Button>
      <Button variant="secondary" isDisabled={step === "saving"} onPress={() => setStep("button")} className={SECONDARY}>Cancel</Button>
    </section>
  );
}
