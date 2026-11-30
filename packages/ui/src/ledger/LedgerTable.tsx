import { Table } from "@heroui/react";
import type { LedgerRow, Where } from "@sidebar/core";
import { ledgerTime, whereWord } from "./format";

// Colour roles from mockups/README.md. Every badge carries its word, so colour never carries meaning alone.
const BADGE: Record<Where, string> = {
  "on-device": "bg-[#E3F4EE] text-[#0B6B50]",
  cloud: "bg-[#FDF0E1] text-[#7A3A05]",
  lookup: "bg-[#F0F2F5] text-[#344054]",
  account: "bg-[#F0F2F5] text-[#344054]",
};

const HEAD = "rounded-none after:hidden border-b border-[#E4E7EC] !bg-transparent px-5 py-3 text-xs leading-4 font-semibold uppercase tracking-[0.05em] text-[#475467]";
const CELL = "border-[#F0F2F5] px-5 py-3 align-middle text-sm leading-5";

export function LedgerTable({ rows, now }: { rows: readonly LedgerRow[]; now: Date }) {
  return (
    <Table variant="secondary" className="rounded-xl border border-[#E4E7EC] bg-white shadow-none">
      <Table.ScrollContainer>
        <Table.Content aria-label="Every request Sidebar's code made" className="min-w-[720px]">
          <Table.Header>
            <Table.Column isRowHeader id="time" className={`${HEAD} w-[90px]`}>Time</Table.Column>
            <Table.Column id="task" className={HEAD}>Task</Table.Column>
            <Table.Column id="where" className={`${HEAD} w-[120px]`}>Ran where</Table.Column>
            <Table.Column id="sent" className={`${HEAD} w-[40%]`}>What left this device</Table.Column>
          </Table.Header>
          <Table.Body>
            {rows.map((r) => {
              const { day, time } = ledgerTime(r.at, now);
              return (
                <Table.Row key={r.id} id={r.id} className="border-b border-[#F0F2F5] last:border-0">
                  <Table.Cell className={`${CELL} whitespace-nowrap text-[#475467] tabular-nums`}>
                    <time dateTime={new Date(r.at).toISOString()} className="flex flex-col">
                      {day && <span>{day}</span>}
                      <span>{time}</span>
                    </time>
                  </Table.Cell>
                  <Table.Cell className={`${CELL} font-medium`}>{r.task}</Table.Cell>
                  <Table.Cell className={CELL}>
                    <span className={`inline-block whitespace-nowrap rounded-[10px] px-[9px] py-1 text-xs font-semibold ${BADGE[r.where]}`}>{whereWord(r.where)}</span>
                  </Table.Cell>
                  <Table.Cell className={`${CELL} wrap-anywhere text-[#344054]`}>{r.sent}</Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
