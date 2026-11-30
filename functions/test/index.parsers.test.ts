// Fixtures, fetched 2026-11-30 (User-Agent: Sidebar-index-builder):
//  BILLSTATUS-119hr6644.xml  <- https://www.govinfo.gov/bulkdata/BILLSTATUS/119/hr/BILLSTATUS-119hr6644.xml (cut to the elements the parser reads)
//  two-bills.zip             <- that file plus a trimmed BILLSTATUS-119hr5141.xml (same source), zipped with the system `zip`
//  wi-subject-index-D.html   <- https://docs.legis.wisconsin.gov/document/subjectindex/2025/D (redirects to /2025/related/subject_index/index/d), whole page
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { fieldCoverage, parseBillStatus } from "../src/index/billStatus";
import { groupWisconsin, parseSubjectIndexPage } from "../src/index/wiSubjectIndex";
import { readZip } from "../src/index/zip";

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url);
const hr6644 = readFileSync(fixture("BILLSTATUS-119hr6644.xml"), "utf8");
const page = readFileSync(fixture("wi-subject-index-D.html"), "utf8");

describe("parseBillStatus", () => {
  it("reads the fields of H.R. 6644", () => {
    const bill = parseBillStatus(hr6644)!;
    expect(bill.billId).toBe("us-119-hr-6644");
    expect(bill.title).toBe("21st Century ROAD to Housing Act");
    expect(bill.subjects[0]).toBe("Housing and Community Development");
    expect(bill.subjects).toContain("Housing and community development funding");
    expect(bill.subjects.length).toBeLessThanOrEqual(30);
    expect(bill.lines).toHaveLength(1);
    expect(bill.lines[0]).toMatch(/^This act establishes and modifies various federal housing programs\./);
    expect(bill.lines[0]).not.toMatch(/[<>]|&[a-z#0-9]+;/);
    expect(bill.lines[0]!.length).toBeLessThanOrEqual(400);
    expect(bill.sponsorId).toBe("H001072");
    expect(bill.updated).toBe("2026-07-11");
  });

  const DISPLAY = /^ {8}<titleType>Display Title<\/titleType>/m;
  const noDisplay = hr6644.replace(/<item>\s*<titleType>Display Title<\/titleType>[\s\S]*?<\/item>/, "");

  it("the Display Title wins even after a misleading 'for portions of this bill' short title", () => {
    expect(hr6644).toMatch(DISPLAY);
    const trap = hr6644.replace("<titles>", "<titles>\n<item><titleType>Short Title(s) as Introduced for portions of this bill</titleType><title>FEHB Protection Act of 2025</title></item>");
    expect(parseBillStatus(trap)!.title).toBe("21st Century ROAD to Housing Act");
  });

  it("without a Display Title the bill-level title is used, then the official title as introduced", () => {
    expect(noDisplay).not.toMatch(DISPLAY);
    const billLevel = noDisplay.replace(/^ {4}<title>.*<\/title>$/m, "    <title>Bill level title</title>");
    expect(parseBillStatus(billLevel)!.title).toBe("Bill level title");
    const none = billLevel.replace(/^ {4}<title>.*<\/title>$/m, "");
    expect(parseBillStatus(none)!.title).toBe("A bill to increase the supply of housing in America, and for other purposes.");
    expect(parseBillStatus(none.replace(/<titleType>Official Title as Introduced/, "<titleType>Other"))).toBeNull();
  });

  it("a bill with no summary has no lines", () => {
    const none = hr6644.replace(/<summaries>[\s\S]*<\/summaries>/, "");
    expect(parseBillStatus(none)!.lines).toEqual([]);
  });

  it("a file with no bill number is null", () => {
    expect(parseBillStatus(hr6644.replace(/^ {4}<number>\d+<\/number>$/m, ""))).toBeNull();
    expect(parseBillStatus("<billStatus></billStatus>")).toBeNull();
  });

  it("resolutions are not indexed", () => {
    expect(parseBillStatus(hr6644.replace("<type>HR</type>", "<type>HRES</type>"))).toBeNull();
  });

  it("decodes entities and tags in the newest summary; a bold label that is not the bill title stays", () => {
    const xml = hr6644.replace(/^ {4}<summaries>[\s\S]*^ {4}<\/summaries>/m,
      "    <summaries>\n<summary><actionDate>2025-01-01</actionDate><text>old</text></summary>\n" +
      "<summary><actionDate>2025-02-01</actionDate><text><![CDATA[<p><strong>T</strong></p><p>Cuts R&amp;D &lt;fees&gt;&nbsp;by &#8220;half&#8221; &#x27;now&#39;.<br/><br/>Next</p>]]></text></summary>\n    </summaries>");
    expect(parseBillStatus(xml)!.lines).toEqual(["T Cuts R&D <fees> by “half” 'now'. Next"]);
  });

  it("decodes a non-CDATA summary once and keeps a code point whole at the 400 cut", () => {
    const summaries = (body: string) => hr6644.replace(/^ {4}<summaries>[\s\S]*^ {4}<\/summaries>/m,
      `    <summaries>\n<summary><actionDate>2025-02-01</actionDate><text>${body}</text></summary>\n    </summaries>`);
    expect(parseBillStatus(summaries("&lt;p&gt;Fees &amp;amp; &amp;lt;b&amp;gt; &lt;br/&gt;end&lt;/p&gt;"))!.lines).toEqual(["Fees &amp; &lt;b&gt; end"]);
    const long = parseBillStatus(summaries("<![CDATA[" + "a".repeat(399) + "\u{1F600}tail]]>"))!.lines[0]!;
    expect(Array.from(long)).toHaveLength(400);
    expect(long.endsWith("\u{1F600}")).toBe(true);
  });

  it("caps subjects at 30: the policy area first, then terms in file order", () => {
    const terms = Array.from({ length: 40 }, (_, i) => `<item><name>Term ${i}</name></item>`).join("");
    const xml = hr6644.replace(/<legislativeSubjects>[\s\S]*?<\/legislativeSubjects>/, `<legislativeSubjects>${terms}</legislativeSubjects>`);
    const subjects = parseBillStatus(xml)!.subjects;
    expect(subjects).toHaveLength(30);
    expect(subjects[0]).toBe("Housing and Community Development");
    expect(subjects[29]).toBe("Term 28");
  });

  it("does not depend on indentation: 2-space and no-indent files give the same record", () => {
    const original = parseBillStatus(hr6644)!;
    expect(parseBillStatus(hr6644.replace(/^( +)/gm, (m) => " ".repeat(m.length / 2)))).toEqual(original);
    expect(parseBillStatus(hr6644.replace(/^[ \t]+/gm, ""))).toEqual(original);
    expect(parseBillStatus(hr6644.replace(/^ {4}/gm, "\t"))).toEqual(original);
  });

  it("a <relatedBills> block before the bill's own fields cannot supply their values", () => {
    const related = `<relatedBills><item><number>1</number><type>S</type><congress>1</congress><title>Wrong title</title>
      <latestAction><actionDate>1999-01-01</actionDate></latestAction><policyArea><name>Wrong area</name></policyArea>
      <sponsors><item><bioguideId>Z000000</bioguideId></item></sponsors></item></relatedBills>`;
    const moved = hr6644.replace("<bill>", `<bill>\n${related}`);
    expect(parseBillStatus(moved)).toEqual(parseBillStatus(hr6644));
    const noDisplayTitle = noDisplay.replace("<bill>", `<bill>\n${related}`);
    expect(parseBillStatus(noDisplayTitle)!.title).toBe("21st Century ROAD to Housing Act");
  });

  it("fieldCoverage is the share of bills with each field", () => {
    const base = parseBillStatus(hr6644)!;
    const bare = { ...base, sponsorId: null, updated: "", subjects: [] };
    expect(fieldCoverage([base, bare, base, base])).toEqual({ sponsor: 0.75, updated: 0.75, subjects: 0.75 });
    expect(fieldCoverage([])).toEqual({ sponsor: 0, updated: 0, subjects: 0 });
  });
});

describe("parseSubjectIndexPage", () => {
  const { entries, next, lastHeading } = parseSubjectIndexPage(page, 2025);

  it("reads headings, lines and bills from the real D page", () => {
    expect(entries).toContainEqual({
      heading: "Dairy product — Regulation",
      line: "Lab-grown milk in food products: requirements for sale, service, and labeling",
      billId: "wi-2025-ab-1024",
    });
    // "Dairy product, see also Food" keeps its entries under the heading without the cross-reference clause.
    expect(entries).toContainEqual({ heading: "Dairy product", line: "Dairy cattle innovation program established in WEDC", billId: "wi-2025-ab-363" });
    expect(entries.some((e) => /, see /.test(e.heading))).toBe(false);
    expect(entries.some((e) => e.line.startsWith("see"))).toBe(false);
    expect(new Set(entries.map((e) => e.billId.split("-")[2]))).toEqual(new Set(["ab", "sb", "ajr", "sjr"]));
    expect(lastHeading).toBe(entries[entries.length - 1]!.heading);
  });

  it("the page starts mid-heading: entries before the first heading take the carried heading, or are skipped", () => {
    const withoutCarry = parseSubjectIndexPage(page, 2025);
    const withCarry = parseSubjectIndexPage(page, 2025, "Criminal identification and investigation");
    expect(withCarry.entries.length).toBeGreaterThan(withoutCarry.entries.length);
    expect(withCarry.entries[0]).toMatchObject({ heading: "Criminal identification and investigation", billId: "wi-2025-ab-50" });
    expect(withCarry.entries[0]!.line).toMatch(/^Background checks on all transfers of firearms, penalty provision; JRCCP may report \[Sec\. 325,.*\]$/);
  });

  it("next is the absolute Down link, null when there is none", () => {
    expect(next).toBe("https://docs.legis.wisconsin.gov/2025/related/subject_index/index/d/damage_to_property/_12?down=1");
    expect(parseSubjectIndexPage(page.replace(/<div class='navigation'><a href='[^']*down=1'>Down<\/a><\/div>/, ""), 2025).next).toBeNull();
  });

  it("pure cross-references are not headings with entries", () => {
    const html =
      `<div class="qsSubject  level2"><a class="reference" href="/document/subjectindex/2025/x">x</a>Dairy farm, see <a href="/y">Farm and farming</a></div>` +
      `<div class="qsAbstract">Stray line - <a rel="session/2025/REG/AB1" href="/z">AB1</a></div>`;
    expect(parseSubjectIndexPage(html, 2025).entries).toEqual([]);
  });

  it("a line followed by several bill anchors gives one entry per bill", () => {
    const html = `<div class="qsSubject  level2"><a class="reference" href="/a">a</a>Heading</div>` +
      `<div class="qsAbstract extra">Companion measures - <a rel="session/2025/REG/AB1" href="/z">AB1</a>, <a rel="session/2025/REG/SB2" href="/z">SB2</a></div>`;
    expect(parseSubjectIndexPage(html, 2025).entries).toEqual([
      { heading: "Heading", line: "Companion measures", billId: "wi-2025-ab-1" },
      { heading: "Heading", line: "Companion measures", billId: "wi-2025-sb-2" },
    ]);
  });

  it("matches the class by token: a second class is fine, qsAbstractFoo is not", () => {
    const html = `<div class="qsSubject level2 more"><a class="reference" href="/a">a</a>Heading</div>` +
      `<div class="qsAbstractFoo">Not a line - <a rel="session/2025/REG/AB9" href="/z">AB9</a></div>` +
      `<div class="more qsAbstract">A line - <a rel="session/2025/REG/AB3" href="/z">AB3</a></div>`;
    expect(parseSubjectIndexPage(html, 2025).entries).toEqual([{ heading: "Heading", line: "A line", billId: "wi-2025-ab-3" }]);
  });

  it("skips resolutions and rules", () => {
    const html =
      `<div class="qsSubject  level2"><a class="reference" href="/a">a</a>Heading</div>` +
      `<div class="qsAbstract">A resolution - <a rel="session/2025/REG/AR4" href="/z">AR4</a></div>` +
      `<div class="qsAbstract">Joint - <a rel="session/2025/REG/SJR63" href="/z">SJR63</a></div>`;
    expect(parseSubjectIndexPage(html, 2025).entries).toEqual([{ heading: "Heading", line: "Joint", billId: "wi-2025-sjr-63" }]);
  });
});

describe("groupWisconsin", () => {
  const entry = (heading: string, line: string, billId = "wi-2025-ab-50") => ({ heading, line, billId });
  it("keeps one record per bill", () => {
    const out = groupWisconsin([
      entry("Nuclear power", "Nuclear power plant feasibility study [Sec. 165]"),
      entry("Dairy product", "Dairy cow ID"),
      entry("Nuclear power", "Nuclear power plant feasibility study [Sec. 165]"),
      entry("Tax", "Income tax rates", "wi-2025-sb-1"),
      entry("Bridges", "Bridge aid"),
    ]);
    expect(out).toHaveLength(2);
    const ab50 = out.find((b) => b.billId === "wi-2025-ab-50")!;
    expect(ab50.subjects).toEqual(["Nuclear power", "Dairy product", "Bridges"]);
    expect(ab50.lines).toEqual(["Nuclear power plant feasibility study [Sec. 165]", "Dairy cow ID", "Bridge aid"]);
    expect(ab50.title).toBe("Nuclear power plant feasibility study [Sec. 165]");
    expect(ab50).toMatchObject({ sponsorId: null, updated: "" });
  });
  it("drops a seventh line and cuts a long line to 300 characters", () => {
    const many = Array.from({ length: 7 }, (_, i) => entry(`H${i}`, `Line ${i}`));
    expect(groupWisconsin(many)[0]!.lines).toHaveLength(6);
    expect(groupWisconsin(many)[0]!.subjects).toHaveLength(7);
    expect(groupWisconsin([entry("H", "x".repeat(400))])[0]!.lines[0]).toHaveLength(300);
  });
});

describe("readZip", () => {
  it("lists both files and returns their text", () => {
    const files = [...readZip(readFileSync(fixture("two-bills.zip")))];
    expect(files.map((f) => f.name)).toEqual(["BILLSTATUS-119hr6644.xml", "BILLSTATUS-119hr5141.xml"]);
    expect(files[0]!.text()).toBe(hr6644);
    expect(parseBillStatus(files[1]!.text())!.billId).toBe("us-119-hr-5141");
  });

  it("reads a stored (method 0) entry", () => {
    const zip = buildZip("a.txt", Buffer.from("hello"), 0);
    expect([...readZip(zip)].map((f) => f.text())).toEqual(["hello"]);
  });

  it("refuses a ZIP64 archive", () => {
    expect(() => [...readZip(buildZip("a.txt", Buffer.from("x"), 0, { zip64: true }))]).toThrow(/ZIP64/);
  });

  it("refuses an unsupported compression method", () => {
    expect(() => [...readZip(buildZip("a.txt", Buffer.from("x"), 12))]).toThrow(/compression method 12/);
  });

  it("refuses something that is not a zip", () => {
    expect(() => [...readZip(new Uint8Array([1, 2, 3]))]).toThrow(/not a zip archive/);
  });

  it("still reads an archive with a trailing comment", () => {
    const zip = buildZip("a.txt", Buffer.from("hello"), 8, { comment: "made by a test" });
    expect([...readZip(zip)].map((f) => f.text())).toEqual(["hello"]);
  });
});

/** A one-entry zip assembled by hand; `method` is written to the headers as given. */
function buildZip(name: string, data: Buffer, method: number, opts: { zip64?: boolean; comment?: string } = {}): Uint8Array {
  const body = method === 8 ? deflateRawSync(data) : data;
  const nameBuf = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(method, 10);
  central.writeUInt32LE(opts.zip64 ? 0xffffffff : body.length, 20);
  central.writeUInt32LE(opts.zip64 ? 0xffffffff : data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  const localPart = Buffer.concat([local, nameBuf, body]);
  const centralPart = Buffer.concat([central, nameBuf]);
  const comment = Buffer.from(opts.comment ?? "");
  const eocd = Buffer.alloc(22);
  eocd.writeUInt16LE(comment.length, 20);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(centralPart.length, 12);
  eocd.writeUInt32LE(localPart.length, 16);
  return Buffer.concat([localPart, centralPart, eocd, comment]);
}
