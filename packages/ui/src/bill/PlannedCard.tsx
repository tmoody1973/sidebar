import type { ReactNode } from "react";

// A card for a part of the designed page that a later plan builds. It says so, carries no source badge
// (nothing ran), and shows no sample facts (rule 4).
export function PlannedCard({ title, children, compact = false }: { title: string; children: ReactNode; compact?: boolean }) {
  return (
    <section aria-label={title} className={`flex flex-col rounded-xl border border-[#E4E7EC] bg-white ${compact ? "gap-2.5 p-5" : "gap-3 px-6 py-5"}`}>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <p className="text-sm leading-[1.55] text-[#344054]">{children}</p>
    </section>
  );
}
