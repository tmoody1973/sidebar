// GovInfo bulk "bill status" XML (one file per bill) -> an index record. Read on 2026-11-30: the fields below
// sit at fixed indents inside <bill>, so anchored regular expressions are enough; no XML library.

import { formatBillId } from "@sidebar/core";
import { decodeEntities, plainText, type IndexedBill } from "./types";

const TYPES: Record<string, "hr" | "s" | "hjres" | "sjres"> = { HR: "hr", S: "s", HJRES: "hjres", SJRES: "sjres" };
const MAX_LINE = 400;
const MAX_SUBJECTS = 12;

// The bill's own children sit at four spaces; nested elements (related bills, actions) sit deeper.
const child = (xml: string, tag: string): string | undefined =>
  new RegExp(`^ {4}<${tag}>(.*?)</${tag}>$`, "m").exec(xml)?.[1]?.trim();
const block = (xml: string, tag: string): string =>
  new RegExp(`^ {4}<${tag}>([\\s\\S]*?)^ {4}</${tag}>`, "m").exec(xml)?.[1] ?? "";
const inner = (xml: string, tag: string): string | undefined =>
  new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1];
const items = (xml: string): string[] => [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1] ?? "");

/** Short title of the latest version (the file lists the newest version first), else the official title. */
function titleOf(xml: string): string | undefined {
  const titles = items(block(xml, "titles")).map((i) => ({ type: inner(i, "titleType") ?? "", title: inner(i, "title") ?? "" }));
  const pick = titles.find((t) => t.type.startsWith("Short Title") && t.title.trim())
    ?? titles.find((t) => t.type.startsWith("Official Title as Introduced") && t.title.trim());
  const found = pick?.title ?? child(xml, "title");
  return found ? decodeEntities(found).trim() || undefined : undefined;
}

/** The newest summary's text: tags removed, entities decoded, the bold title label dropped, 400 characters. */
function summaryLine(xml: string): string[] {
  const summaries = [...block(xml, "summaries").matchAll(/<summary>([\s\S]*?)<\/summary>/g)].map((m) => ({
    date: inner(m[1] ?? "", "actionDate") ?? "",
    text: inner(m[1] ?? "", "text") ?? "",
  }));
  const newest = summaries.reduce<(typeof summaries)[number] | null>((best, s) => (best && best.date > s.date ? best : s), null);
  if (!newest) return [];
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(newest.text);
  const html = (cdata?.[1] ?? decodeEntities(newest.text)).replace(/^\s*(?:<p>\s*)?<strong>[\s\S]*?<\/strong>\s*(?:<\/p>)?/i, "");
  const text = plainText(html).slice(0, MAX_LINE).trim();
  return text ? [text] : [];
}

function subjectsOf(xml: string): string[] {
  const policy = /<policyArea>\s*<name>([\s\S]*?)<\/name>/.exec(xml)?.[1];
  const legislative = items(inner(block(xml, "subjects"), "legislativeSubjects") ?? "").map((i) => inner(i, "name") ?? "");
  const all = [policy ?? "", ...legislative].map((s) => decodeEntities(s).trim()).filter(Boolean);
  return [...new Set(all)].slice(0, MAX_SUBJECTS);
}

/** null when the file has no usable bill type, number, congress or title (resolutions are not indexed). */
export function parseBillStatus(xml: string): IndexedBill | null {
  const type = TYPES[child(xml, "type") ?? ""];
  const number = Number(child(xml, "number"));
  const congress = Number(child(xml, "congress"));
  const title = titleOf(xml);
  if (!type || !Number.isInteger(number) || number < 1 || !Number.isInteger(congress) || congress < 1 || !title) return null;
  return {
    billId: formatBillId({ jurisdiction: "us", congressOrSession: congress, type, number }),
    title,
    lines: summaryLine(xml),
    subjects: subjectsOf(xml),
    sponsorId: /<bioguideId>([A-Z]\d{6})<\/bioguideId>/.exec(block(xml, "sponsors"))?.[1] ?? null,
    updated: /^ {4}<latestAction>\s*<actionDate>(\d{4}-\d{2}-\d{2})<\/actionDate>/m.exec(xml)?.[1] ?? "",
  };
}
