import { Card, Link } from "@heroui/react";

export function NotFoundPage({ docketHref }: { docketHref: string }) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-semibold">Page not found</h1>
      <Card className="gap-3 rounded-xl border border-[#E4E7EC] bg-white p-5 shadow-none">
        <p className="text-sm text-[#344054]">There is no Sidebar page at this address.</p>
        <Link href={docketHref} className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-[#1F4FD8]">
          Go to your docket
        </Link>
      </Card>
    </div>
  );
}
