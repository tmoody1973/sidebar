import { ProgressBar } from "@heroui/react";

// The design's 8 px download bar (Settings: full green; Onboarding: blue on grey). percent null = unknown, so it moves on its own.
export function ModelBar({ percent, label, fill, track }: { percent: number | null; label: string; fill: string; track: string }) {
  return (
    <ProgressBar aria-label={label} value={percent ?? undefined} isIndeterminate={percent === null} minValue={0} maxValue={100} className="h-2 w-full">
      <ProgressBar.Track className={`h-2 rounded-[4px] ${track}`}>
        <ProgressBar.Fill className={`h-2 rounded-[4px] ${fill}`} />
      </ProgressBar.Track>
    </ProgressBar>
  );
}
