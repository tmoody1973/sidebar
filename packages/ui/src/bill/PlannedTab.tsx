import type { BillRecord } from "@sidebar/core";

export function PlannedTab({ tab }: { tab: "opinion" | "lobbying"; record: BillRecord }) {
  return (
    <section className="rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 className="text-[15px] font-semibold">{tab === "opinion" ? "Two models read the same official summary" : "Who reported lobbying on this bill"}</h2>
    </section>
  );
}
