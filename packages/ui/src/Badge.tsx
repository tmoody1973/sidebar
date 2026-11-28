// One source badge per AI block. Colour roles from mockups/README.md; the word carries the meaning.

const STYLES = {
  "on-device": { label: "On-device", className: "bg-[#E3F4EE] text-[#0B6B50]" },
  cloud: { label: "Cloud", className: "bg-[#FDF0E1] text-[#7A3A05]" },
  lookup: { label: "Lookup", className: "bg-[#F0F2F5] text-[#344054]" },
} as const;

export type BadgeKind = keyof typeof STYLES;

export function Badge({ kind }: { kind: BadgeKind }) {
  const { label, className } = STYLES[kind];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${className}`}>{label}</span>;
}
