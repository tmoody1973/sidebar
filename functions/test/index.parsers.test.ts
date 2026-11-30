// Fixtures, fetched 2026-11-30 (User-Agent: Sidebar-index-builder):
//  BILLSTATUS-119hr6644.xml  <- https://www.govinfo.gov/bulkdata/BILLSTATUS/119/hr/BILLSTATUS-119hr6644.xml (cut to the elements the parser reads)
//  two-bills.zip             <- that file plus a trimmed BILLSTATUS-119hr5141.xml (same source), zipped with the system `zip`
//  wi-subject-index-D.html   <- https://docs.legis.wisconsin.gov/document/subjectindex/2025/D (redirects to /2025/related/subject_index/index/d), whole page
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { fieldCoverage, parseBillStatus } from "../src/index/billStatus";
import { groupWisconsin, parseSubjectIndexPage, resolveWisconsin } from "../src/index/wiSubjectIndex";
import { readZip } from "../src/index/zip";
import { decodeHtml, decodeXml } from "../src/index/types";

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

  it("decodes a non-CDATA summary as HTML-in-XML and keeps a code point whole at the 400 cut", () => {
    const summaries = (body: string) => hr6644.replace(/^ {4}<summaries>[\s\S]*^ {4}<\/summaries>/m,
      `    <summaries>\n<summary><actionDate>2025-02-01</actionDate><text>${body}</text></summary>\n    </summaries>`);
    // Round 3 reversed the round-1 expectation ("&amp;lt;" stays "&lt;"): an escaped summary is HTML inside XML,
    // so it is XML-unescaped once and its HTML entities are then decoded once: "&amp;amp;" -> "&", "&amp;lt;" -> "<".
    expect(parseBillStatus(summaries("&lt;p&gt;Fees &amp;amp; &amp;lt;b&amp;gt; &lt;br/&gt;end&lt;/p&gt;"))!.lines).toEqual(["Fees & <b> end"]);
    const long = parseBillStatus(summaries("<![CDATA[" + "a".repeat(399) + "\u{1F600}tail]]>"))!.lines[0]!;
    expect(Array.from(long)).toHaveLength(400);
    expect(long.endsWith("\u{1F600}")).toBe(true);
  });

  describe("a summary that opens with the bill's own title drops the echo", () => {
    const withSummary = (title: string, body: string) => {
      const xml = hr6644
        .replace(/^ {4}<summaries>[\s\S]*^ {4}<\/summaries>/m, `    <summaries>\n<summary><actionDate>2025-02-01</actionDate><text><![CDATA[${body}]]></text></summary>\n    </summaries>`)
        .replace(/<title>21st Century ROAD to Housing Act<\/title>/g, `<title>${title}</title>`);
      return parseBillStatus(xml)!.lines;
    };
    const T = "Water Systems PFAS Liability Protection Act";
    const rest = "<p>This bill exempts specified water management entities from liability.</p>";

    it("whatever tag wraps it (real H.R. 1267 opening: <b>)", () => {
      expect(withSummary(T, `<p><b>${T}</b></p> ${rest}`)).toEqual(["This bill exempts specified water management entities from liability."]);
      expect(withSummary(T, `<p><strong>${T}</strong></p>${rest}`)[0]).toMatch(/^This bill exempts/);
      expect(withSummary(T, `<p>${T}</p>${rest}`)[0]).toMatch(/^This bill exempts/);
      expect(withSummary(T, `${T}. ${rest}`)[0]).toMatch(/^This bill exempts/);
    });
    it("a summary that is only the title leaves no line", () => {
      expect(withSummary(T, `<p><b>${T}</b></p>`)).toEqual([]);
    });
    it("text that merely starts like the title is unchanged", () => {
      expect(withSummary("Housing Act", "<p>Housing Act of 1949 programs are expanded.</p>")).toEqual(["Housing Act of 1949 programs are expanded."]);
    });
    it("a bold label that is not one of the bill's titles stays", () => {
      expect(withSummary(T, `<p><b>Some Other Heading</b></p>${rest}`)[0]).toMatch(/^Some Other Heading This bill exempts/);
    });
    it("is removed at most once", () => {
      expect(withSummary(T, `<p><b>${T}</b></p><p>${T} is amended.</p>`)).toEqual([`${T} is amended.`]);
    });
  });

  describe("summaries are HTML inside XML (CDATA or XML-escaped), then plain text", () => {
    const withText = (title: string, textXml: string) =>
      parseBillStatus(hr6644
        .replace(/^ {4}<summaries>[\s\S]*^ {4}<\/summaries>/m, `    <summaries>\n<summary><actionDate>2025-02-01</actionDate><text>${textXml}</text></summary>\n    </summaries>`)
        .replace(/<title>21st Century ROAD to Housing Act<\/title>/g, `<title>${title}</title>`))!.lines;
    const escape = (html: string) => html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    it("both forms of the same sentence give the same text; &nbsp; becomes a space", () => {
      const html = "<p>This bill&nbsp;expands&nbsp;the AT&amp;T rules &mdash; see &sect;5 &#169; &#xA9; &unknown; &lt;x&gt;.</p>";
      const cdata = withText("T", `<![CDATA[${html}]]>`);
      expect(cdata).toEqual(["This bill expands the AT&T rules \u2014 see \u00a75 \u00a9 \u00a9 &unknown; <x>."]);
      expect(withText("T", escape(html))).toEqual(cdata);
    });
    it("the escaped H.R. 91 opening parses with the echo removed", () => {
      const html = "&lt;p&gt;&lt;strong&gt;Freedom for Farmers Act of &lt;/strong&gt;&lt;strong&gt;2025&lt;/strong&gt;&lt;/p&gt;&lt;p&gt;This bill abolishes the program.&lt;/p&gt;";
      expect(withText("Freedom for Farmers Act of 2025", html)).toEqual(["This bill abolishes the program."]);
      expect(withText("Freedom for Farmers Act", html)).toEqual(["This bill abolishes the program."]);
    });
    it("titles and subject terms are XML text only", () => {
      const xml = hr6644.replace(/<title>21st Century ROAD to Housing Act<\/title>/g, "<title>AT&amp;amp;T &amp;nbsp;Act</title>");
      expect(parseBillStatus(xml)!.title).toBe("AT&amp;T &nbsp;Act");
    });
  });

  describe("an untagged title echo is dropped when the summary's standard opening follows", () => {
    const run = (title: string, body: string) =>
      parseBillStatus(hr6644
        .replace(/^ {4}<summaries>[\s\S]*^ {4}<\/summaries>/m, `    <summaries>\n<summary><actionDate>2025-02-01</actionDate><text><![CDATA[${body}]]></text></summary>\n    </summaries>`)
        .replace(/<title>21st Century ROAD to Housing Act<\/title>/g, `<title>${title}</title>`))!.lines;

    it("the real shapes", () => {
      expect(run("Freedom for Farmers Act", "<p><strong>Freedom for Farmers Act of </strong><strong>2025</strong> This bill abolishes the program.</p>")).toEqual(["This bill abolishes the program."]);
      expect(run("BNA Fairness Act", "<p><strong>BNA Fairness Ac</strong>t This bill requires fairness.</p>")).toEqual(["This bill requires fairness."]);
      expect(run("Venue Named Under Exception Act", "<p><strong>Venue Named Under Exception Act or the VENUE Act</strong> This bill changes venue.</p>")).toEqual(["This bill changes venue."]);
      expect(run("Public Order and Safety Act of 2025", "<p>Public Order and Safety Act of 2025 or the POST Act of 2025 The bill directs the Attorney General to report.</p>")).toEqual(["The bill directs the Attorney General to report."]);
    });
    it("stays when there is no standard opening within 80 characters, or a full stop in between", () => {
      expect(run("Housing Act", "<p>Housing Act of 1949 programs are amended.</p>")).toEqual(["Housing Act of 1949 programs are amended."]);
      expect(run("Housing Act", "<p>Housing Act of 1949 programs are amended. This bill adds rules.</p>")).toEqual(["Housing Act of 1949 programs are amended. This bill adds rules."]);
      expect(run("Housing Act", `<p>Housing Act ${"word ".repeat(20)}This bill adds rules.</p>`)[0]).toMatch(/^Housing Act word/);
    });
    it("a bold label that is not one of the bill's titles stays", () => {
      expect(run("Housing Act", "<p><strong>Other Name Act</strong> This bill adds rules.</p>")).toEqual(["Other Name Act This bill adds rules."]);
    });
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

const PATH = "/2025/related/subject_index/index/x";
/** Divs shaped like the real ones: heading and description divs each carry their own data-path. */
const hd = (slug: string, name: string, attrs = "") =>
  `<div class="qsSubject  level2" data-path="${PATH}/${slug}"   data-cites='[]'${attrs}><a class="reference" href="/a">${slug}</a>${name}</div>`;
const ln = (slug: string, n: number, text: string, ...bills: string[]) =>
  `<div class="qsAbstract" data-path="${PATH}/${slug}/_${n}"   data-cites='[]'>${text} - ${bills.map((b) => `<a rel="session/2025/REG/${b}" href="/z">${b}</a>`).join(", ")}</div>`;

describe("parseSubjectIndexPage", () => {
  const { headings, lines, next } = parseSubjectIndexPage(page, 2025);

  it("reads headings and lines (each with its own path) from the real D page", () => {
    expect(lines).toHaveLength(67);
    expect(headings.map((h) => h.name)).toEqual(expect.arrayContaining(["Dairy product", "Dairy product — Regulation", "Damage (to property)"]));
    const dairy = headings.find((h) => h.name === "Dairy product — Regulation")!;
    expect(dairy.path).toBe("/2025/related/subject_index/index/d/dairy_product___regulation");
    expect(lines).toContainEqual({
      path: `${dairy.path}/_1`,
      headingPath: dairy.path,
      line: "Lab-grown milk in food products: requirements for sale, service, and labeling",
      billIds: ["wi-2025-ab-1024"],
    });
    expect(headings.some((h) => /, see /.test(h.name))).toBe(false);
    expect(new Set(lines.flatMap((l) => l.billIds.map((b) => b.split("-")[2])))).toEqual(new Set(["ab", "sb", "ajr", "sjr"]));
  });

  it("a line before the page's first heading keeps the path of the heading it belongs to", () => {
    expect(lines[0]).toMatchObject({ headingPath: "/2025/related/subject_index/index/c/criminal_identification_and_investigation", billIds: ["wi-2025-ab-50"] });
    expect(lines[0]!.line).toMatch(/^Background checks on all transfers of firearms, penalty provision; JRCCP may report \[Sec\. 325,.*\]$/);
  });

  it("next is the absolute Down link, null when there is none", () => {
    expect(next).toBe("https://docs.legis.wisconsin.gov/2025/related/subject_index/index/d/damage_to_property/_12?down=1");
    expect(parseSubjectIndexPage(page.replace(/<div class='navigation'><a href='[^']*down=1'>Down<\/a><\/div>/, ""), 2025).next).toBeNull();
  });

  it("cross-reference divs produce no heading ('see also' ones keep the heading, trimmed)", () => {
    const html = hd("dairy_farm", "Dairy farm, see <a href=\"/y\">Farm and farming</a>") + hd("dairy_product", "Dairy product, see also <a href=\"/y\">Food</a>");
    expect(parseSubjectIndexPage(html, 2025).headings).toEqual([{ path: `${PATH}/dairy_product`, name: "Dairy product" }]);
  });

  it("a line followed by several bill anchors is one line with several bill ids", () => {
    const out = parseSubjectIndexPage(ln("h", 1, "Companion measures", "AB1", "SB2"), 2025);
    expect(out.lines).toEqual([{ path: `${PATH}/h/_1`, headingPath: `${PATH}/h`, line: "Companion measures", billIds: ["wi-2025-ab-1", "wi-2025-sb-2"] }]);
  });

  it("matches the class by token and reads data-path whatever the attribute order", () => {
    const html = `<div data-cites='[]' data-path="${PATH}/k" class="qsSubject level2 more"><a class="reference" href="/a">k</a>Heading K</div>` +
      `<div class="qsAbstractFoo" data-path="${PATH}/k/_1">Not a line - <a rel="session/2025/REG/AB9" href="/z">AB9</a></div>` +
      `<div data-path="${PATH}/k/_2" class="more qsAbstract">A line - <a rel="session/2025/REG/AB3" href="/z">AB3</a></div>`;
    const out = parseSubjectIndexPage(html, 2025);
    expect(out.headings).toEqual([{ path: `${PATH}/k`, name: "Heading K" }]);
    expect(out.lines).toEqual([{ path: `${PATH}/k/_2`, headingPath: `${PATH}/k`, line: "A line", billIds: ["wi-2025-ab-3"] }]);
  });

  it("a description div without a data-path ending /_n is not a line; a heading without data-path is skipped", () => {
    const html = `<div class="qsAbstract">No path - <a rel="session/2025/REG/AB1" href="/z">AB1</a></div>` +
      `<div class="qsAbstract" data-path="${PATH}/h">Wrong path - <a rel="session/2025/REG/AB2" href="/z">AB2</a></div>` +
      `<div class="qsSubject  level2"><a class="reference" href="/a">a</a>No path heading</div>`;
    const out = parseSubjectIndexPage(html, 2025);
    expect(out.lines).toEqual([]);
    expect(out.headings).toEqual([]);
  });

  it("only regular-session links of this session are bills (special-session MY6 AB 1 is not regular AB 1)", () => {
    const my6 = "Special education and school age parents program funding; second per pupil state aid; JSCTE appendix report";
    const anchor = (rel: string, label: string) => `<a rel="session/${rel}" href="/document/session/${rel}" title="x">${label}</a>`;
    const one = (anchors: string) => parseSubjectIndexPage(`<div class="qsAbstract" data-path="${PATH}/h/_1"   data-cites='[]'>${my6} - ${anchors}</div>`, 2025).lines;
    expect(one(anchor("2025/MY6/AB1", "My6 AB1"))).toEqual([{ path: `${PATH}/h/_1`, headingPath: `${PATH}/h`, line: my6, billIds: [] }]);
    expect(one(anchor("2025/REG/SB5", "SB5") + " " + anchor("2025/MY6/SB5", "My6 SB5"))[0]!.billIds).toEqual(["wi-2025-sb-5"]);
    expect(one(anchor("2023/REG/AB7", "AB7"))[0]!.billIds).toEqual([]);
  });

  it("keeps a line whose bills are all resolutions or rules, with no bill ids", () => {
    const out = parseSubjectIndexPage(ln("h", 1, "A resolution", "AR4") + ln("h", 2, "Joint", "SJR63"), 2025);
    expect(out.lines.map((l) => l.billIds)).toEqual([[], ["wi-2025-sjr-63"]]);
  });
});

describe("the real overlapping pages", () => {
  const read = (n: string) => parseSubjectIndexPage(readFileSync(fixture(n), "utf8"), 2025);

  it("page 003 starts with lines of an earlier heading than page 002's last one", () => {
    const p2 = read("wi-admin-002.html");
    const p3 = read("wi-admin-003.html");
    expect(p2.headings.at(-1)!.name).toBe("Administration, Department of — Boards and other subdivisions");
    const { entries, unresolved } = resolveWisconsin([p2, p3]);
    expect(unresolved).toBe(0);
    const lead = p3.lines[0]!;
    expect(entries).toContainEqual({ heading: "Administration, Department of — Agency and general functions", line: lead.line, billId: lead.billIds[0] });
    expect(entries).not.toContainEqual({ heading: "Administration, Department of — Boards and other subdivisions", line: lead.line, billId: lead.billIds[0] });
  });

  it("the 26 lines repeated on pages 258 and 259 give one entry per bill under Youth", () => {
    const p258 = read("wi-youth-258.html");
    const p259 = read("wi-youth-259.html");
    const heading = read("wi-youth-heading.html");
    expect(p258.lines).toHaveLength(77);
    expect(p259.lines).toHaveLength(26);
    expect(p259.headings).toEqual([]); // cross-reference divs only: a page of leading lines parses fine
    expect(heading.headings).toEqual([{ path: "/2025/related/subject_index/index/y/youth", name: "Youth" }]);
    expect(p258.headings).toEqual([]);
    const out = resolveWisconsin([heading, p258, p259]);
    expect(out).toMatchObject({ lines: 77, repeated: 26, unresolved: 0 });
    expect(new Set(out.entries.map((e) => e.heading))).toEqual(new Set(["Youth"]));
    const billsOf74to99 = p259.lines.flatMap((l) => l.billIds);
    for (const id of new Set(billsOf74to99)) {
      const tail = p259.lines.filter((l) => l.billIds.includes(id)).map((l) => l.line);
      for (const line of tail) expect(out.entries.filter((e) => e.billId === id && e.line === line)).toHaveLength(1);
    }
  });
});

describe("resolveWisconsin", () => {
  const pageOf = (html: string) => parseSubjectIndexPage(html, 2025);

  it("files a line under the heading its own path names, wherever it sits in the page", () => {
    const out = resolveWisconsin([pageOf(hd("a", "Heading A") + ln("a", 1, "One", "AB1")), pageOf(ln("a", 2, "Two", "AB2", "SB3") + hd("b", "Heading B") + ln("b", 1, "Three", "AB4"))]);
    expect(out.entries).toEqual([
      { heading: "Heading A", line: "One", billId: "wi-2025-ab-1" },
      { heading: "Heading A", line: "Two", billId: "wi-2025-ab-2" },
      { heading: "Heading A", line: "Two", billId: "wi-2025-sb-3" },
      { heading: "Heading B", line: "Three", billId: "wi-2025-ab-4" },
    ]);
    expect(out).toMatchObject({ lines: 3, repeated: 0, unresolved: 0 });
  });

  it("counts a line seen twice once, and a line whose heading never appears as unresolved with no entry", () => {
    const first = pageOf(hd("a", "Heading A") + ln("a", 1, "One", "AB1") + ln("ghost", 1, "Orphan", "AB9"));
    const out = resolveWisconsin([first, pageOf(ln("a", 1, "One", "AB1"))]);
    expect(out.entries).toEqual([{ heading: "Heading A", line: "One", billId: "wi-2025-ab-1" }]);
    expect(out).toMatchObject({ lines: 2, repeated: 1, unresolved: 1 });
  });

  it("the first name seen for a path wins", () => {
    const out = resolveWisconsin([pageOf(hd("a", "First name")), pageOf(hd("a", "Second name") + ln("a", 1, "One", "AB1"))]);
    expect(out.entries[0]!.heading).toBe("First name");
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

describe("entity decoding is safe", () => {
  it("a name on Object's prototype is not an entity: it stays as written", () => {
    for (const decode of [decodeHtml, decodeXml]) {
      expect(decode("a &constructor; b &toString; c &hasOwnProperty; d &__proto__;")).toBe("a &constructor; b &toString; c &hasOwnProperty; d &__proto__;");
      expect(decode("&amp;&lt;")).toBe("&<");
    }
    expect(decodeHtml("&mdash;&nbsp;")).toBe("\u2014 ");
  });
  it("a surrogate code point (0xD800-0xDFFF) stays as written, never a lone surrogate", () => {
    expect(decodeHtml("x &#xD800; &#xdfff; &#55296; y")).toBe("x &#xD800; &#xdfff; &#55296; y");
    expect(decodeHtml("&#xD7FF;&#xE000;&#x1F600;")).toBe("\uD7FF\uE000\u{1F600}");
  });
});
