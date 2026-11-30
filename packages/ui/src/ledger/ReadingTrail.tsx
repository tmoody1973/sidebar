// Decision D4(a): nothing records a reading trail yet, so the section is shown with an honest empty state.
export function ReadingTrail() {
  return (
    <section aria-labelledby="reading-trail-heading" className="flex flex-col gap-2.5 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="reading-trail-heading" className="text-[17px] font-semibold">Reading trail</h2>
        <span className="rounded-[10px] bg-[#E3F4EE] px-[9px] py-1 text-xs font-medium text-[#0B6B50]">Stored on this device only</span>
      </div>
      <p className="text-[13px] text-[#475467]">Which articles led you to which bills.</p>
      <p className="border-t border-[#F0F2F5] pt-2.5 text-sm text-[#344054]">Sidebar does not keep a reading trail yet. When it does, the list will stay on this device.</p>
    </section>
  );
}
