import { Button, Link, Table } from "@heroui/react";
import { stageFromRecord, stageLabel } from "@sidebar/core";
import { chamberLabel, rowNumber, shortDate, UNREACHABLE_TITLE, type DocketRow } from "./rows";

// The design's row: number, title, where, stage, date; plus a narrow sixth cell for Remove (decision D6a).
const ROW =
  "grid grid-cols-[110px_minmax(200px,2fr)_minmax(120px,1fr)_minmax(160px,1.2fr)_110px_auto] items-center gap-4 max-[1023px]:min-w-[900px] min-[1024px]:grid-cols-[84px_minmax(0,1fr)_96px_128px_80px_88px] min-[1024px]:gap-3 min-[1024px]:px-4 border-b border-[#F0F2F5] px-5 py-3.5 text-[#101828] outline-none cursor-pointer motion-safe:transition-colors hover:bg-[#F6F7F9] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1F4FD8] last:border-b-0";
// HeroUI cells carry their own padding, rule and white fill; the design draws the rule and spacing on the row.
const CELL = "block !h-auto !border-0 !bg-transparent !p-0";

interface DocketTableProps {
  topic: string;
  rows: readonly DocketRow[];
  now: Date;
  billHref(billId: string): string;
  onRemove(row: DocketRow): void;
}

export function DocketTable({ topic, rows, now, billHref, onRemove }: DocketTableProps) {
  return (
    <section className="flex flex-col gap-2">
      <h2 tabIndex={-1} data-topic-heading={topic} className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#475467] outline-none">
        {topic}
      </h2>
      <Table className="overflow-hidden rounded-xl border border-[#E4E7EC] !bg-white !p-0 shadow-none">
        <Table.ScrollContainer>
          <Table.Content aria-label={topic} className="block w-full max-[1023px]:min-w-[900px] bg-transparent">
            <Table.Header className="sr-only">
              <Table.Column isRowHeader>Bill</Table.Column>
              <Table.Column>Title</Table.Column>
              <Table.Column>Where</Table.Column>
              <Table.Column>Stage</Table.Column>
              <Table.Column>Last action</Table.Column>
              <Table.Column>Remove</Table.Column>
            </Table.Header>
            <Table.Body className="block">
              {rows.map((row) => {
                const { entry, record } = row;
                const number = rowNumber(row);
                const href = billHref(entry.billId);
                return (
                  <Table.Row key={entry.billId} id={entry.billId} href={href} className={ROW}>
                    <Table.Cell className={CELL}>
                      <Link href={href} data-bill-link={entry.billId} className="font-display text-[15px] font-semibold text-[#101828] no-underline">
                        {number}
                      </Link>
                    </Table.Cell>
                    <Table.Cell className={`${CELL} text-sm font-medium`}>{record ? (record.shortTitle ?? record.title) : UNREACHABLE_TITLE}</Table.Cell>
                    <Table.Cell className={`${CELL} text-[13px] text-[#475467]`}>{record ? chamberLabel(record) : ""}</Table.Cell>
                    <Table.Cell className={`${CELL} text-[13px] text-[#344054]`}>{record ? stageLabel(record, stageFromRecord(record)) : ""}</Table.Cell>
                    <Table.Cell className={`${CELL} text-right text-[13px] tabular-nums text-[#475467]`}>{shortDate(record?.latestAction?.date ?? null, now)}</Table.Cell>
                    <Table.Cell className={CELL}>
                      <Button
                        variant="tertiary"
                        aria-label={`Remove ${number} from your docket`}
                        data-remove-for={entry.billId}
                        onPress={() => onRemove(row)}
                        className="-my-3.5 h-11 min-h-11 bg-transparent px-3 text-[13px] font-medium text-[#344054] hover:bg-[#F0F2F5]"
                      >
                        Remove
                      </Button>
                    </Table.Cell>
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
    </section>
  );
}
