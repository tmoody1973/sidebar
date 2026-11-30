import { Card, Link } from "@heroui/react";

const PAGES = {
  watches: {
    title: "Topic watches",
    subtitle: "Follow an issue without knowing a bill number.",
    body: "Topic watches are not built yet. Until then, save bills from the Sidebar panel or add them to your docket by number.",
  },
  settings: {
    title: "Settings",
    subtitle: null,
    body: "This page is not built yet. AI mode and cloud consent are in Settings inside the Sidebar panel in Google Chrome.",
  },
} as const;

// Honest placeholder for a navigation item whose page a later plan builds (decision: unbuilt pages say so).
export function PlannedPage({ page, docketHref }: { page: keyof typeof PAGES; docketHref: string }) {
  const { title, subtitle, body } = PAGES[page];
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-3xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-[#475467]">{subtitle}</p>}
      </div>
      <Card className="gap-3 rounded-xl border border-[#E4E7EC] bg-white p-5 shadow-none">
        <p className="text-sm text-[#344054]">{body}</p>
        <Link href={docketHref} className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-[#1F4FD8]">
          Go to your docket
        </Link>
      </Card>
    </div>
  );
}
