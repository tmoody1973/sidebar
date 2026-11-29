import { Button, buttonVariants } from "@heroui/react";

// One message card, as in mockups/States.dc.html: title, body, optional progress bar, a primary action and an optional secondary.
// A button with an href is a real link (opens in a new tab); the caller renders any footer sentence at the bottom of the panel.
export interface StateAction {
  label: string;
  onPress?: () => void;
  href?: string;
  /** For a button that shows or hides content: its aria-expanded value. */
  expanded?: boolean;
}

const SIZE = "min-h-11 w-full rounded-lg text-sm font-semibold";
const PRIMARY = SIZE; // colours come from HeroUI's primary variant (--accent), so hover and pressed still show
export const SECONDARY_COLOURS = "border border-[#D0D5DD] bg-white text-[#101828]";
const SECONDARY = `${SIZE} ${SECONDARY_COLOURS}`;

function Action({ action, variant }: { action: StateAction; variant: "primary" | "secondary" }) {
  const extra = variant === "primary" ? PRIMARY : SECONDARY;
  if (action.href) {
    return (
      <a href={action.href} target="_blank" rel="noopener noreferrer" className={`${buttonVariants({ variant })} ${extra} inline-flex items-center justify-center`}>
        {action.label}
      </a>
    );
  }
  return (
    <Button variant={variant} className={extra} onPress={action.onPress} aria-expanded={action.expanded}>
      {action.label}
    </Button>
  );
}

export function StateCard({ title, body, progress, primary, secondary }: {
  title: string;
  body: string;
  /** Download progress as a whole percent (0 to 100). */
  progress?: number;
  primary?: StateAction;
  secondary?: StateAction;
}) {
  return (
    <section className="flex flex-col gap-2.5 rounded-xl border border-[#E4E7EC] bg-white p-[18px]">
      <h2 className="text-base font-semibold leading-[1.3] text-[#101828]">{title}</h2>
      <p className="text-sm leading-normal text-[#344054]">{body}</p>
      {progress !== undefined && (
        <div role="img" aria-label={`Download ${progress} percent complete`} className="h-2 overflow-hidden rounded bg-[#E4E7EC]">
          <div className="h-full bg-[#1F4FD8]" style={{ width: `${progress}%` }} />
        </div>
      )}
      {primary && <Action action={primary} variant="primary" />}
      {secondary && <Action action={secondary} variant="secondary" />}
    </section>
  );
}
