import type { BillRecord } from "@sidebar/core";

const OPINION = {
  heading: "Two models read the same official summary",
  body: "This tab is not built yet. It will compare what the on-device model and the cloud model each say the official summary does, and ask before anything is sent to the cloud.",
};
const LOBBYING_HEADING = "Who reported lobbying on this bill";
const LOBBYING_FEDERAL = "This tab is not built yet. It will list organizations whose federal lobbying reports at LDA.gov name this bill. Filings show who reported lobbying; they do not show a position or any effect on votes.";
const LOBBYING_WISCONSIN = "This tab is not built yet. Federal lobbying reports at LDA.gov cover bills in Congress; Wisconsin lobbying records are not part of Sidebar yet.";

// Second opinion and Lobbying are later plans. Their tabs say so: no sample numbers, no badge (nothing ran), nothing invented (rule 4).
export function PlannedTab({ tab, record }: { tab: "opinion" | "lobbying"; record: BillRecord }) {
  const heading = tab === "opinion" ? OPINION.heading : LOBBYING_HEADING;
  const body = tab === "opinion" ? OPINION.body : record.jurisdiction === "us" ? LOBBYING_FEDERAL : LOBBYING_WISCONSIN;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <h2 className="text-[15px] font-semibold">{heading}</h2>
      <p className="text-sm leading-[1.5] text-[#344054]">{body}</p>
      {tab === "opinion" && (
        <p className="text-[13px] text-[#475467]">
          <a href={record.officialUrl} target="_blank" rel="noreferrer" className="text-[#1F4FD8] underline">Official record</a>
        </p>
      )}
    </section>
  );
}
