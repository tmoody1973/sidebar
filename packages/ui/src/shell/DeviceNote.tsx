import { useEffect, useState } from "react";
import { startOfWeek, totalsOf, type Ledger } from "@sidebar/core";
import type { ModelStatus } from "@sidebar/ai";
import { modelStatusText } from "../ModelStatusChip";

export interface DeviceNoteProps {
  ledger: Pick<Ledger, "list">;
  modelStatus: () => Promise<ModelStatus>;
  scope: "extension" | "website";
  now?: () => Date;
}

type State = { status: ModelStatus | "checking" | "failed"; sent: number | null };

function sentWords(n: number): string {
  if (n === 0) return "none";
  return n === 1 ? "once, with your approval" : `${n} times, with your approval`;
}

// Design: "On-device model ready. Article text sent this week: none." Green when ready, grey otherwise.
export function DeviceNote({ ledger, modelStatus, scope, now = () => new Date() }: DeviceNoteProps) {
  const [state, setState] = useState<State>({ status: "checking", sent: null });

  useEffect(() => {
    let live = true;
    (async () => {
      const [status, sent] = await Promise.all([
        modelStatus().catch((): "failed" => "failed"),
        ledger
          .list()
          .then((rows) => {
            const from = startOfWeek(now());
            return totalsOf(rows.filter((r) => r.at >= from)).articleTextSent;
          })
          .catch(() => null),
      ]);
      if (live) setState({ status, sent });
    })();
    return () => {
      live = false;
    };
    // The note describes this moment; props are stable page wiring.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = state.status === "available";
  const first =
    state.status === "checking" ? "Checking the on-device model." : state.status === "failed" ? "Could not check the on-device model." : `${modelStatusText(state.status)}.`;
  const where = scope === "website" ? "Article text sent from this website this week" : "Article text sent this week";
  const second = state.status === "checking" || state.sent === null ? "" : ` ${where}: ${sentWords(state.sent)}.`;
  return (
    <div className={`mt-6 rounded-[10px] p-3 text-xs leading-normal ${ready ? "bg-[#E3F4EE] text-[#0B6B50]" : "bg-[#F0F2F5] text-[#344054]"}`}>{first + second}</div>
  );
}
