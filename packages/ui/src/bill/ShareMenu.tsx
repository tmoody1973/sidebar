import { useState } from "react";
import { Dropdown, Header } from "@heroui/react";
import { citation, citationStyles, contextParagraph, type BillRecord, type CitationStyle, type StageResult } from "@sidebar/core";

type Key = "link" | "context" | CitationStyle;

const OK: Record<"link" | "context" | "citation", string> = {
  link: "Link copied. It holds only the bill number.",
  context: "Copied. It has only facts from the official record.",
  citation: "Citation copied. Check it against your style guide.",
};
const FAILED = "Could not copy. Try again.";
const ITEM = "min-h-11 px-3 text-sm";
const STYLE_LABEL: Record<CitationStyle, string> = { apa: "APA style", mla: "MLA style", chicago: "Chicago style" };

function textFor(key: Key, record: BillRecord, stage: StageResult, shareHref: string): string {
  if (key === "link") return shareHref;
  if (key === "context") return contextParagraph(record, stage);
  return citation(record, key);
}

// Copy actions only. Nothing is posted anywhere and no request is made, so no ledger row is written.
// The link is the page's website address: it carries the bill ID and nothing else.
export function ShareMenu({ record, stage, shareHref }: { record: BillRecord; stage: StageResult; shareHref: string }) {
  const [message, setMessage] = useState("");

  const copy = async (key: Key) => {
    try {
      if (!navigator.clipboard) throw new Error("No Clipboard API");
      await navigator.clipboard.writeText(textFor(key, record, stage, shareHref));
      setMessage(OK[key === "link" || key === "context" ? key : "citation"]);
    } catch (error) {
      console.error("Copy failed", error);
      setMessage(FAILED);
    }
  };

  return (
    <>
      <Dropdown>
        <Dropdown.Trigger className="inline-flex h-11 items-center rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm font-semibold text-[#101828]">
          Share
        </Dropdown.Trigger>
        <Dropdown.Popover>
          <Dropdown.Menu aria-label="Share this bill" onAction={(key) => void copy(key as Key)}>
            <Dropdown.Item id="link" textValue="Copy link to this page" className={ITEM}>Copy link to this page</Dropdown.Item>
            <Dropdown.Item id="context" textValue="Copy context paragraph" className={ITEM}>Copy context paragraph</Dropdown.Item>
            <Dropdown.Section>
              <Header className="px-3 pt-2 text-xs font-semibold text-[#475467]">Copy citation</Header>
              {citationStyles(record).map((id) => (
                <Dropdown.Item key={id} id={id} textValue={STYLE_LABEL[id]} className={ITEM}>{STYLE_LABEL[id]}</Dropdown.Item>
              ))}
            </Dropdown.Section>
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
      {/* Full-width last line of the header's button row; empty until something is copied. */}
      <p role="status" className={message ? "order-last basis-full text-[13px] text-[#344054]" : "sr-only"}>{message}</p>
    </>
  );
}
