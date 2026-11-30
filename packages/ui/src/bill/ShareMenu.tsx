import type { BillRecord, StageResult } from "@sidebar/core";
import { Button } from "@heroui/react";

export function ShareMenu(_props: { record: BillRecord; stage: StageResult; shareHref: string }) {
  return <Button variant="secondary" className="h-11 rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm font-semibold text-[#101828]">Share</Button>;
}
