import { Button, Card } from "@heroui/react";
import { PLACE_NAME, type Place, type RelatedPick } from "./related";
import { agreementLabel, displayNumber, ordinal, parseBillId, type Votes } from "@sidebar/core";
import { Badge } from "@sidebar/ui";

function where(billId: string): string {
  const p = parseBillId(billId);
  if (!p) return "";
  return p.jurisdiction === "us" ? `U.S. Congress · ${ordinal(p.congressOrSession)} Congress` : `Wisconsin · ${p.congressOrSession}–${p.congressOrSession + 1} session`;
}

// The cloud judges with the same rotated votes (packages/ai reader.ts, voteMany); only the place differs from agreementLabel.
const agreement = (votes: Votes, via: "device" | "cloud") =>
  via === "cloud" ? `Checked with the cloud model: ${votes.agree} of ${votes.asked} checks agreed (answer order rotated).` : agreementLabel(votes);

// "Wisconsin and Congress", "Wisconsin or Congress", "Congress": the places in the order given (wi, us).
export const placeNames = (places: readonly Place[], joiner: "and" | "or" = "and") => places.map((p) => PLACE_NAME[p]).join(` ${joiner} `);

// "Related bills", never "the bill": the story cites no number, so these are matches by topic.
// via: where the bills were judged; a cloud search says so and carries the Cloud badge (one source badge per card).
// searched: the places whose records answered; failed: the places that could not be reached (bills shown from the others only).
// stopped: judging ended before every found bill was checked; `searched` then holds only the places whose bills were judged.
export function RelatedBills({ picks, judged, searched, failed, stopped = false, via = "device", onWatch }: { picks: RelatedPick[]; judged: number; searched: readonly Place[]; failed: readonly Place[]; stopped?: boolean; via?: "device" | "cloud"; onWatch?: () => Promise<void> }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="related-heading">
      <div className="flex flex-col gap-1">
        <h2 id="related-heading" className="text-[15px] font-semibold">Related bills</h2>
        <p className="text-xs leading-relaxed text-[#475467]">
          {`This story does not cite a bill number. Sidebar checked ${judged} official ${judged === 1 ? "bill" : "bills"} from ${placeNames(searched)} ${via === "cloud" ? "with the cloud model" : "on your device"}. Showing ${picks.length} that ${picks.length === 1 ? "shares" : "share"} this story's subject. Check the official text before relying on them.`}
        </p>
        {stopped && <p className="text-xs leading-relaxed text-[#475467]">Sidebar could not finish checking the bills it found, so this list may not be complete.</p>}
        {failed.length > 0 && (
          <p className="text-xs leading-relaxed text-[#475467]">{`Sidebar could not reach the records for ${placeNames(failed)}, so this shows ${placeNames(searched)} only.`}</p>
        )}
      </div>
      {picks.map((pick) => {
        const parts = parseBillId(pick.billId);
        return (
          <Card key={pick.billId}>
            <Card.Header>
              <div className="flex items-baseline justify-between gap-2">
                <Card.Title className="text-lg font-semibold">{parts ? displayNumber(parts) : pick.billId}</Card.Title>
                <span className="text-xs text-[#475467]">{where(pick.billId)}</span>
              </div>
              <Card.Description className="text-[15px] font-semibold text-[#101828]">{pick.title}</Card.Description>
            </Card.Header>
            <Card.Content className="flex flex-col gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#475467]">{pick.match === "same policy" ? "Same policy" : "Same subject area"}</p>
              {pick.reason && (
                <p className="text-sm leading-relaxed text-[#344054]">
                  <span className="font-medium">Related because:</span> {pick.reason}
                </p>
              )}
              <p className="text-xs text-[#475467]">{agreement(pick.votes, via)}</p>
              <Badge kind={via === "cloud" ? "cloud" : "on-device"} />
            </Card.Content>
            <Card.Footer>
              <button type="button" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL(`bill.html?id=${encodeURIComponent(pick.billId)}`) })} className="min-h-11 text-sm font-medium text-[#1F4FD8] underline">
                Details and official record
              </button>
            </Card.Footer>
          </Card>
        );
      })}
      {onWatch && (
        <Button variant="outline" onPress={() => void onWatch()} className="h-11 min-h-11 w-full rounded-lg border border-[#1F4FD8] bg-white text-sm font-semibold text-[#1F4FD8]">
          Watch this topic
        </Button>
      )}
    </section>
  );
}
