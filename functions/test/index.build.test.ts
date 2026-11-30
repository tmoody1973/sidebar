import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const logged = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
vi.mock("firebase-functions/logger", () => logged);

import { buildCongress, buildWisconsin, runNightlyBuild, type IndexStore } from "../src/index/build";
import { chunkBills, createIndexStore, MAX_CHUNK_BYTES, type DocStore } from "../src/index/store";
import type { IndexedBill } from "../src/index/types";

const NOW = new Date("2026-11-30T09:30:00Z");

beforeEach(() => {
  logged.error.mockClear();
  logged.warn.mockClear();
  logged.info.mockClear();
});

// ---------- fakes ----------

/** A zip of stored (method 0) entries, assembled by hand. */
function zipOf(files: Record<string, string>): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const nameBuf = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    const part = Buffer.concat([local, nameBuf, data]);
    locals.push(part);
    centrals.push(Buffer.concat([central, nameBuf]));
    offset += part.length;
  }
  const centralAll = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(centrals.length, 8);
  eocd.writeUInt16LE(centrals.length, 10);
  eocd.writeUInt32LE(centralAll.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralAll, eocd]);
}

const TYPE_TAG: Record<string, string> = { hr: "HR", s: "S", hjres: "HJRES", sjres: "SJRES" };
function billXml(type: string, n: number, over: { sponsor?: boolean; subjects?: boolean; updated?: boolean } = {}): string {
  const { sponsor = true, subjects = true, updated = true } = over;
  return `<billStatus><bill><number>${n}</number><type>${TYPE_TAG[type]}</type><congress>119</congress><title>Bill ${type} ${n}</title>` +
    (sponsor ? "<sponsors><item><bioguideId>A000001</bioguideId></item></sponsors>" : "") +
    (updated ? "<latestAction><actionDate>2026-01-02</actionDate></latestAction>" : "") +
    (subjects ? "<policyArea><name>Energy</name></policyArea>" : "") +
    "</bill></billStatus>";
}
const archive = (type: string, count: number, over: Parameters<typeof billXml>[2] = {}, junk = 0): Uint8Array => {
  const files: Record<string, string> = {};
  for (let i = 1; i <= count; i++) files[`BILLSTATUS-119${type}${i}.xml`] = billXml(type, i, over);
  for (let i = 0; i < junk; i++) files[`BILLSTATUS-119${type}-junk${i}.xml`] = "<not a bill/>";
  return zipOf(files);
};
const congressUrl = (type: string) => `https://www.govinfo.gov/bulkdata/BILLSTATUS/119/${type}/BILLSTATUS-119-${type}.zip`;

function memoryStore(prior: number | null = null): IndexStore & { write: ReturnType<typeof vi.fn> } {
  return {
    read: vi.fn(async () => null),
    write: vi.fn(async () => {}),
    count: vi.fn(async () => prior),
  } as unknown as IndexStore & { write: ReturnType<typeof vi.fn> };
}

// ---------- buildCongress ----------

describe("buildCongress", () => {
  const archives = (): Record<string, Uint8Array> => ({ hr: archive("hr", 4), s: archive("s", 3), hjres: archive("hjres", 2), sjres: archive("sjres", 1) });

  it("reads the four archives, parses every bill and stores one index", async () => {
    const zips = archives();
    const fetchBytes = vi.fn(async (url: string) => zips[url.split("/")[6]!]!);
    const store = memoryStore();
    const result = await buildCongress({ fetchBytes, store, now: () => NOW }, 119);
    expect(result).toEqual({ id: "us-119", count: 10 });
    expect(fetchBytes.mock.calls.map((c) => c[0])).toEqual(["hr", "s", "hjres", "sjres"].map(congressUrl));
    expect(store.write).toHaveBeenCalledTimes(1);
    const [id, bills, builtAt] = store.write.mock.calls[0] as [string, IndexedBill[], number];
    expect(id).toBe("us-119");
    expect(builtAt).toBe(NOW.getTime());
    expect(bills).toHaveLength(10);
    expect(bills.every((b) => b && b.billId.startsWith("us-119-"))).toBe(true);
    expect(new Set(bills.map((b) => b.billId.split("-")[2]))).toEqual(new Set(["hr", "s", "hjres", "sjres"]));
  });

  it("asks for one archive at a time", async () => {
    const zips = archives();
    let open = 0;
    let most = 0;
    const fetchBytes = async (url: string) => {
      open++;
      most = Math.max(most, open);
      await Promise.resolve();
      open--;
      return zips[url.split("/")[6]!]!;
    };
    await buildCongress({ fetchBytes, store: memoryStore(), now: () => NOW }, 119);
    expect(most).toBe(1);
  });

  it("one archive failing fails the Congress build and writes nothing", async () => {
    const zips = archives();
    const fetchBytes = vi.fn(async (url: string) => {
      if (url.includes("/sjres/")) throw new Error("HTTP 503 from www.govinfo.gov/bulkdata/BILLSTATUS/119/sjres/BILLSTATUS-119-sjres.zip");
      return zips[url.split("/")[6]!]!;
    });
    const store = memoryStore();
    await expect(buildCongress({ fetchBytes, store, now: () => NOW }, 119)).rejects.toThrow(/503/);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("zero bills is a failure, not an empty index", async () => {
    const fetchBytes = async () => zipOf({ "readme.txt": "nothing here" });
    const store = memoryStore();
    await expect(buildCongress({ fetchBytes, store, now: () => NOW }, 119)).rejects.toThrow(/no bill/i);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("a build with fewer than half of last night's bills is refused and the old index stays", async () => {
    const store = memoryStore(2000);
    const fetchBytes = async (url: string) => archives()[url.split("/")[6]!]!;
    const attempt = buildCongress({ fetchBytes, store, now: () => NOW }, 119);
    await expect(attempt).rejects.toThrow(/10.*2000|2000.*10/);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("exactly half of last night's bills is accepted", async () => {
    const store = memoryStore(20);
    const fetchBytes = async (url: string) => archives()[url.split("/")[6]!]!;
    await expect(buildCongress({ fetchBytes, store, now: () => NOW }, 119)).resolves.toEqual({ id: "us-119", count: 10 });
  });

  it("the first build ever has nothing to compare with and is stored", async () => {
    const store = memoryStore(null);
    const fetchBytes = async (url: string) => archives()[url.split("/")[6]!]!;
    await buildCongress({ fetchBytes, store, now: () => NOW }, 119);
    expect(store.write).toHaveBeenCalledTimes(1);
  });

  it("fails and stores nothing when a field's coverage collapses (the source's layout changed)", async () => {
    for (const over of [{ sponsor: false }, { updated: false }, { subjects: false }] as const) {
      const fetchBytes = async (url: string) => (url.includes("/hr/") ? archive("hr", 120, over) : archive(url.split("/")[6]!, 1));
      const store = memoryStore();
      await expect(buildCongress({ fetchBytes, store, now: () => NOW }, 119)).rejects.toThrow(/coverage/i);
      expect(store.write).not.toHaveBeenCalled();
    }
  });

  it("a young session (every bill dated within 60 days, few with subjects) is built and stored", async () => {
    const young = (type: string) => zipOf(Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`BILLSTATUS-119${type}${i + 1}.xml`, billXml(type, i + 1, { subjects: false }).replace("2026-01-02", "2026-11-20")])));
    const store = memoryStore();
    await expect(buildCongress({ fetchBytes: async (u) => young(u.split("/")[6]!), store, now: () => NOW }, 119)).resolves.toMatchObject({ count: 480 });
    expect(store.write).toHaveBeenCalledTimes(1);
  });

  it("the subjects guard still fails an old session whose older bills lack subjects", async () => {
    // 100 older bills without subjects, plus 300 young ones with subjects: overall 0.75, among the older ones 0.
    const mixed = (type: string) => zipOf(Object.fromEntries(Array.from({ length: 100 }, (_, i) => {
      const old = i < 25;
      return [`BILLSTATUS-119${type}${i + 1}.xml`, billXml(type, i + 1, { subjects: !old }).replace("2026-01-02", old ? "2026-01-02" : "2026-11-20")];
    })));
    const store = memoryStore();
    await expect(buildCongress({ fetchBytes: async (u) => mixed(u.split("/")[6]!), store, now: () => NOW }, 119)).rejects.toThrow(/subjects/i);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("an archive with no .xml files fails the Congress build and names the type", async () => {
    const fetchBytes = async (url: string) => (url.includes("/hjres/") ? zipOf({ "readme.txt": "empty" }) : archive(url.split("/")[6]!, 5));
    const store = memoryStore();
    await expect(buildCongress({ fetchBytes, store, now: () => NOW }, 119)).rejects.toThrow(/hjres/);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("skips files that do not parse and logs how many, up to 5% of an archive", async () => {
    // 3 of 100 files are junk in every archive.
    const fetchBytes = async (url: string) => archive(url.split("/")[6]!, 97, {}, 3);
    const store = memoryStore();
    const result = await buildCongress({ fetchBytes, store, now: () => NOW }, 119);
    expect(result.count).toBe(97 * 4);
    expect(JSON.stringify(logged.warn.mock.calls)).toMatch(/skipped/i);
    expect(JSON.stringify(logged.warn.mock.calls)).toMatch(/12/);
  });

  it("fails when more than 5% of an archive's files do not parse", async () => {
    const fetchBytes = async (url: string) => (url.includes("/hr/") ? archive("hr", 90, {}, 10) : archive(url.split("/")[6]!, 5));
    const store = memoryStore();
    await expect(buildCongress({ fetchBytes, store, now: () => NOW }, 119)).rejects.toThrow(/did not parse/i);
    expect(store.write).not.toHaveBeenCalled();
  });
});

// ---------- buildWisconsin ----------

const WI = "https://docs.legis.wisconsin.gov";
const FIRST = `${WI}/document/subjectindex/2025/A`;
const pageUrl = (n: number) => `${WI}/2025/related/subject_index/index/p${n}?down=1`;
const wiHeading = (i: number) => `<div class="qsSubject x" data-path="/p/h${i}"><a class="reference" href="/x/${i}">h${i}</a>Heading ${i}</div>`;
const wiLine = (heading: number, n: number, text: string, bill: number) =>
  `<div class="qsAbstract x" data-path="/p/h${heading}/_${n}">${text} - <a rel="session/2025/REG/AB${bill}">AB${bill}</a></div>`;
/** One page: headings h0..h(k-1), each with one bill; `down` is the Down link (absent on none). */
function wiPage(firstHeading: number, headings: number, down: string | null): string {
  let html = "<html><body>";
  for (let i = firstHeading; i < firstHeading + headings; i++) {
    html += wiHeading(i) + wiLine(i, 1, `Line for bill ${i}`, i + 1);
  }
  if (down) html += `<div class='navigation'><a href='${down}'>Down</a></div>`;
  return html + "</body></html>";
}
/** Three pages of 40 headings (120 headings, 120 bills). The last page's Down link points to itself, as the real one does. */
const threePages = (): Record<string, string> => ({
  [FIRST]: wiPage(0, 40, pageUrl(2)),
  [pageUrl(2)]: wiPage(40, 40, pageUrl(3)),
  [pageUrl(3)]: wiPage(80, 40, pageUrl(3)),
});
const fakeFetchText = (pages: Record<string, string>) => vi.fn(async (url: string) => {
  const html = pages[url];
  if (html === undefined) throw new Error(`HTTP 404 from ${new URL(url).host}${new URL(url).pathname}`);
  return html;
});

describe("buildWisconsin", () => {
  it("follows Down links until the walk ends, waits 300 ms between pages, and stores one record per bill", async () => {
    const fetchText = fakeFetchText(threePages());
    const sleep = vi.fn(async () => {});
    const store = memoryStore();
    const result = await buildWisconsin({ fetchText, sleep, store, now: () => NOW }, 2025);
    expect(result).toEqual({ id: "wi-2025", count: 120 });
    // The self-pointing last link ends the walk: three pages, no fourth fetch.
    expect(fetchText.mock.calls.map((c) => c[0])).toEqual([FIRST, pageUrl(2), pageUrl(3)]);
    expect(sleep.mock.calls).toEqual([[300], [300]]);
    const [id, bills, builtAt] = store.write.mock.calls[0] as [string, IndexedBill[], number];
    expect(id).toBe("wi-2025");
    expect(builtAt).toBe(NOW.getTime());
    expect(bills).toHaveLength(120);
    expect(bills[0]).toMatchObject({ billId: "wi-2025-ab-1", subjects: ["Heading 0"], lines: ["Line for bill 0"] });
  });

  it("files a page's leading lines under the heading their own path names, not the previous page's last heading", async () => {
    // Page 2 re-shows the tail of heading 5 (the overlap), though page 1 ended on heading 119.
    const nav = `<div class='navigation'><a href='${pageUrl(2)}'>Down</a></div>`;
    const pages = { [FIRST]: wiPage(0, 120, pageUrl(2)), [pageUrl(2)]: wiLine(5, 2, "Continued line", 900) + nav };
    const store = memoryStore();
    await buildWisconsin({ fetchText: fakeFetchText(pages), sleep: async () => {}, store, now: () => NOW }, 2025);
    const bills = store.write.mock.calls[0]![1] as IndexedBill[];
    expect(bills.find((b) => b.billId === "wi-2025-ab-900")?.subjects).toEqual(["Heading 5"]);
  });

  it("a walk over the real overlapping pages 258 -> 259 is stored and ends on the self-link", async () => {
    const real = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8");
    const down = (html: string) => new URL(/<div class='navigation'><a href='([^']*)'/.exec(html)![1]!, WI).href;
    const [heading, p258, p259] = [real("wi-youth-heading.html"), real("wi-youth-258.html"), real("wi-youth-259.html")];
    const second = down(p258);
    expect(down(p259)).toBe(second);
    const pages = { [FIRST]: heading + p258, [second]: p259 };
    const fetchText = fakeFetchText(pages);
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText, sleep: async () => {}, store, now: () => NOW }, 2025)).resolves.toMatchObject({ id: "wi-2025" });
    expect(fetchText.mock.calls.map((c) => c[0])).toEqual([FIRST, second]);
    const bills = store.write.mock.calls[0]![1] as IndexedBill[];
    expect(new Set(bills.flatMap((b) => b.subjects))).toEqual(new Set(["Youth"]));
  });

  /** A walk of 100 lines under 100 headings, then `ghosts` lines whose heading never appears. */
  const withGhosts = (ghosts: number): Record<string, string> => {
    let tail = "";
    for (let i = 0; i < ghosts; i++) tail += wiLine(1000 + i, 1, `Ghost ${i}`, 5000 + i);
    return { [FIRST]: wiPage(0, 100, pageUrl(2)), [pageUrl(2)]: tail + `<div class='navigation'><a href='${pageUrl(2)}'>Down</a></div>` };
  };

  it("more than 1% of lines under a heading that never appears fails the build and stores nothing", async () => {
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText: fakeFetchText(withGhosts(2)), sleep: async () => {}, store, now: () => NOW }, 2025)).rejects.toThrow(/unresolved|heading/i);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("exactly 1% unresolved is stored", async () => {
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText: fakeFetchText(withGhosts(1)), sleep: async () => {}, store, now: () => NOW }, 2025)).resolves.toMatchObject({ count: 100 });
  });

  it("ends when there is no Down link at all", async () => {
    const pages = { [FIRST]: wiPage(0, 120, null) };
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText: fakeFetchText(pages), sleep: async () => {}, store, now: () => NOW }, 2025)).resolves.toMatchObject({ count: 120 });
  });

  it("a walk of more than 600 pages fails and stores nothing", async () => {
    const fetchText = vi.fn(async (url: string) => {
      const n = url === FIRST ? 0 : Number(/p(\d+)\?/.exec(url)![1]);
      return wiPage(n, 1, pageUrl(n + 1));
    });
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText, sleep: async () => {}, store, now: () => NOW }, 2025)).rejects.toThrow(/600/);
    expect(fetchText).toHaveBeenCalledTimes(600);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("a page with zero lines fails the build", async () => {
    const pages = { ...threePages(), [pageUrl(2)]: "<html>" + `<div class='navigation'><a href='${pageUrl(3)}'>Down</a></div>` + "</html>" };
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText: fakeFetchText(pages), sleep: async () => {}, store, now: () => NOW }, 2025)).rejects.toThrow(/no lines|layout/i);
    expect(store.write).not.toHaveBeenCalled();
  });

  /** `count` pages chained by Down links (the last points to itself); page i holds one bill under heading i % headings. */
  const chain = (count: number, headings: number): Record<string, string> => {
    const pages: Record<string, string> = {};
    for (let i = 0; i < count; i++) {
      const url = i === 0 ? FIRST : pageUrl(i + 1);
      const next = i === count - 1 ? url : pageUrl(i + 2);
      pages[url] = `<div class="qsSubject x" data-path="/p/h${i % headings}">Heading ${i % headings}</div><div class="qsAbstract x" data-path="/p/h${i % headings}/_${i}">Line ${i} - <a rel="session/2025/REG/AB${i + 1}">AB${i + 1}</a></div><div class='navigation'><a href='${next}'>Down</a></div>`;
    }
    return pages;
  };

  it("a small index (5 pages, 30 headings) is stored: a new session is legitimately small", async () => {
    const pages = Object.fromEntries(Array.from({ length: 5 }, (_, i) => {
      const url = i === 0 ? FIRST : pageUrl(i + 1);
      let html = "";
      for (let h = i * 6; h < i * 6 + 6; h++) html += wiHeading(h) + wiLine(h, 1, "L", h + 1);
      return [url, html + `<div class='navigation'><a href='${i === 4 ? url : pageUrl(i + 2)}'>Down</a></div>`];
    }));
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText: fakeFetchText(pages), sleep: async () => {}, store, now: () => NOW }, 2025)).resolves.toMatchObject({ count: 30 });
  });

  it("a full-size walk (60 pages) with only 30 headings fails: the layout changed", async () => {
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText: fakeFetchText(chain(60, 30)), sleep: async () => {}, store, now: () => NOW }, 2025)).rejects.toThrow(/headings/i);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("a Down link to another host fails the build before any request to it", async () => {
    const pages = { ...threePages(), [pageUrl(2)]: wiPage(40, 40, "https://evil.example/x?down=1") };
    const fetchText = fakeFetchText(pages);
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText, sleep: async () => {}, store, now: () => NOW }, 2025)).rejects.toThrow(/host|origin/i);
    expect(fetchText.mock.calls.map((c) => c[0]).some((u) => u.includes("evil.example"))).toBe(false);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("a Down link back to an earlier page fails the build as a cycle", async () => {
    const pages = { ...threePages(), [pageUrl(3)]: wiPage(80, 40, pageUrl(2)) };
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText: fakeFetchText(pages), sleep: async () => {}, store, now: () => NOW }, 2025)).rejects.toThrow(/cycle|again/i);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("a Down link to the page just fetched is the real end of the walk", async () => {
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText: fakeFetchText(threePages()), sleep: async () => {}, store, now: () => NOW }, 2025)).resolves.toMatchObject({ count: 120 });
  });

  it("a failing page fails the build and stores nothing", async () => {
    const pages = threePages();
    delete pages[pageUrl(3)];
    const store = memoryStore();
    await expect(buildWisconsin({ fetchText: fakeFetchText(pages), sleep: async () => {}, store, now: () => NOW }, 2025)).rejects.toThrow(/404/);
    expect(store.write).not.toHaveBeenCalled();
  });

  it("a build with fewer than half of last night's bills is refused", async () => {
    const store = memoryStore(300);
    await expect(buildWisconsin({ fetchText: fakeFetchText(threePages()), sleep: async () => {}, store, now: () => NOW }, 2025)).rejects.toThrow(/120.*300|300.*120/);
    expect(store.write).not.toHaveBeenCalled();
  });
});

// ---------- the scheduled run ----------

describe("runNightlyBuild", () => {
  const deps = (over: { fetchBytes?: (u: string) => Promise<Uint8Array>; fetchText?: (u: string) => Promise<string> } = {}) => ({
    fetchBytes: over.fetchBytes ?? (async (url: string) => archive(url.split("/")[6]!, 2)),
    fetchText: over.fetchText ?? fakeFetchText(threePages()),
    sleep: async () => {},
    store: memoryStore(),
    now: () => NOW,
  });

  it("builds the Congress and Wisconsin indexes for today's Congress and session", async () => {
    const d = deps();
    await runNightlyBuild(d);
    expect(d.store.write.mock.calls.map((c: unknown[]) => c[0]).sort()).toEqual(["us-119", "wi-2025"]);
    expect(logged.error).not.toHaveBeenCalled();
  });

  it("one build failing is logged with its source, does not stop the other, and fails the run", async () => {
    const d = deps({ fetchBytes: async () => { throw new Error("HTTP 503 from www.govinfo.gov/bulkdata"); } });
    await expect(runNightlyBuild(d)).rejects.toThrow(/us-119/);
    expect(d.store.write.mock.calls.map((c: unknown[]) => c[0])).toEqual(["wi-2025"]);
    expect(logged.error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logged.error.mock.calls[0])).toMatch(/us-119/);
    expect(JSON.stringify(logged.error.mock.calls[0])).toMatch(/503/);
  });

  it("Wisconsin failing leaves the Congress index stored and fails the run", async () => {
    const d = deps({ fetchText: async () => { throw new Error("HTTP 500 from docs.legis.wisconsin.gov/x"); } });
    await expect(runNightlyBuild(d)).rejects.toThrow(/wi-2025/);
    expect(d.store.write.mock.calls.map((c: unknown[]) => c[0])).toEqual(["us-119"]);
    expect(logged.error).toHaveBeenCalledTimes(1);
  });
});

// ---------- the store ----------

function fakeDocs(): DocStore & { data: Map<string, Record<string, unknown>>; log: string[]; beforeSet?: (path: string) => Promise<void> | void } {
  const data = new Map<string, Record<string, unknown>>();
  const log: string[] = [];
  const docs: ReturnType<typeof fakeDocs> = {
    data,
    log,
    get: async (path) => data.get(path),
    set: async (path, value) => { await docs.beforeSet?.(path); log.push(`set ${path}`); data.set(path, value); },
    delete: async (path) => { log.push(`delete ${path}`); data.delete(path); },
    listIds: async (collection) => [...data.keys()].filter((k) => k.startsWith(`${collection}/`) && !k.slice(collection.length + 1).includes("/")).map((k) => k.slice(collection.length + 1)),
  };
  return docs;
}
const bill = (n: number, pad = 0): IndexedBill => ({ billId: `us-119-hr-${n}`, title: `Bill ${n}`, lines: ["x".repeat(pad)], subjects: ["Energy"], sponsorId: "A000001", updated: "2026-01-02" });
const big = (n: number) => Array.from({ length: n }, (_, i) => bill(i, 40_000));
const chunkKeys = (docs: { data: Map<string, unknown> }) => [...docs.data.keys()].filter((k) => k.includes("/chunks/"));

describe("the Firestore index store", () => {
  it("writes chunks of at most 600 KB, then the meta document, then removes older chunks", async () => {
    const docs = fakeDocs();
    await createIndexStore(docs).write("us-119", big(50), 1234); // about 2 MB in all
    const chunkSets = docs.log.filter((l) => l.startsWith("set ") && l.includes("/chunks/"));
    expect(chunkSets.length).toBeGreaterThan(1);
    expect(chunkSets[0]).toBe("set billIndex/us-119/chunks/1234-0");
    expect(docs.log.at(-1)).toBe("set billIndex/us-119");
    for (const [path, value] of docs.data) {
      if (!path.includes("/chunks/")) continue;
      // One string field, never an array of maps: one index entry per chunk, not one per bill and field.
      expect(Object.keys(value)).toEqual(["json"]);
      expect(typeof value.json).toBe("string");
      expect(Buffer.byteLength(value.json as string)).toBeLessThanOrEqual(600_000);
    }
    expect(docs.data.get("billIndex/us-119")).toEqual({ builtAt: 1234, count: 50, chunks: chunkSets.length });
  });

  it("read returns the bills in order", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    const bills = big(30);
    await store.write("us-119", bills, 99);
    const got = await store.read("us-119");
    expect(got?.builtAt).toBe(99);
    expect(got?.bills).toEqual(bills);
    expect(await store.count("us-119")).toBe(30);
  });

  it("count reads only the meta document", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    await store.write("wi-2025", [bill(1)], 5);
    const get = vi.spyOn(docs, "get");
    expect(await store.count("wi-2025")).toBe(1);
    expect(get.mock.calls.map((c) => c[0])).toEqual(["billIndex/wi-2025"]);
    expect(await store.count("us-1")).toBeNull();
  });

  it("read returns null when the meta is missing", async () => {
    expect(await createIndexStore(fakeDocs()).read("us-119")).toBeNull();
  });

  it("read returns null when the meta names more chunks than exist", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    await store.write("us-119", big(30), 1);
    const meta = docs.data.get("billIndex/us-119") as { chunks: number };
    docs.data.set("billIndex/us-119", { ...meta, chunks: meta.chunks + 1 });
    expect(await store.read("us-119")).toBeNull();
    docs.data.set("billIndex/us-119", meta);
    expect(await store.read("us-119")).not.toBeNull();
  });

  it.each([
    ["has no json field (the old array-of-maps shape)", { bills: [] }],
    ["holds json that is not a string", { json: 42 }],
    ["holds json that does not parse", { json: '[{"billId":' }],
    ["holds json that is not an array", { json: '{"bills":[]}' }],
  ])("read returns null when a chunk %s", async (_name, damaged) => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    await store.write("us-119", [bill(1), bill(2)], 1);
    docs.data.set("billIndex/us-119/chunks/1-0", damaged);
    expect(await store.read("us-119")).toBeNull();
  });

  it("chunks are measured in UTF-8 bytes of the stored text: curly quotes and dashes at the boundary", () => {
    const quoted = (text: string): IndexedBill => ({ ...bill(1), lines: [text] });
    const first = quoted("\u2019".repeat(100_000)); // 3 bytes each in UTF-8, 1 character
    const base = Buffer.byteLength(JSON.stringify([first, quoted("")]));
    const need = MAX_CHUNK_BYTES - base;
    const fill = (extra: number) => quoted("\u2014".repeat(Math.floor(need / 3)) + "x".repeat((need % 3) + extra));
    const exact = [first, fill(0)];
    expect(Buffer.byteLength(JSON.stringify(exact))).toBe(MAX_CHUNK_BYTES);
    expect(JSON.stringify(exact).length).toBeLessThan(MAX_CHUNK_BYTES / 2); // characters would be far under the limit
    expect(chunkBills(exact)).toHaveLength(1);
    expect(chunkBills([first, fill(1)])).toHaveLength(2);
  });

  it("multi-byte text survives the round trip unchanged", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    const bills = [{ ...bill(1), title: "\u201CSchool Freedom\u201D \u2014 it\u2019s here", lines: ["\u2018A\u2019 \u2014 b"] }, bill(2)];
    await store.write("wi-2025", bills, 7);
    expect((await store.read("wi-2025"))?.bills).toEqual(bills);
  });

  it("read returns null when the chunks hold a different number of bills than the meta says", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    await store.write("us-119", [bill(1), bill(2)], 1);
    docs.data.set("billIndex/us-119", { ...(docs.data.get("billIndex/us-119") as object), count: 5 });
    expect(await store.read("us-119")).toBeNull();
  });

  it("a build whose 4th chunk write fails leaves the previous index readable and unchanged", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    const old = [bill(1), bill(2)];
    await store.write("us-119", old, 1);
    let chunkWrites = 0;
    docs.beforeSet = (path) => { if (path.includes("/chunks/2-") && ++chunkWrites === 4) throw new Error("write failed"); };
    await expect(store.write("us-119", big(50), 2)).rejects.toThrow(/write failed/);
    expect(chunkWrites).toBe(4);
    expect(await store.read("us-119")).toEqual({ builtAt: 1, bills: old });
  });

  it("a reader between the first new chunk and the new meta still gets the old index", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    const old = [bill(1), bill(2)];
    await store.write("us-119", old, 1);
    const seen: unknown[] = [];
    docs.beforeSet = async (path) => { if (path === "billIndex/us-119") seen.push(await store.read("us-119")); };
    await store.write("us-119", big(50), 2);
    expect(seen).toEqual([{ builtAt: 1, bills: old }]);
    expect((await store.read("us-119"))?.builtAt).toBe(2);
  });

  it("after a successful build the previous build's chunks and any stray chunks are gone", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    await store.write("us-119", big(50), 1);
    docs.data.set("billIndex/us-119/chunks/stray", { bills: [] });
    docs.log.length = 0;
    await store.write("us-119", [bill(1)], 2);
    expect(chunkKeys(docs)).toEqual(["billIndex/us-119/chunks/2-0"]);
    const metaAt = docs.log.indexOf("set billIndex/us-119");
    const firstDelete = docs.log.findIndex((l) => l.startsWith("delete "));
    expect(firstDelete).toBeGreaterThan(metaAt);
    expect(docs.log.every((l, i) => i > metaAt || !l.startsWith("delete "))).toBe(true);
  });

  it("strays from a died build are removed by the next successful build", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    await store.write("us-119", [bill(1)], 1);
    let n = 0;
    docs.beforeSet = () => { if (++n === 3) throw new Error("died"); };
    await expect(store.write("us-119", big(50), 2)).rejects.toThrow(/died/);
    docs.beforeSet = undefined;
    expect(chunkKeys(docs).some((k) => k.includes("/2-"))).toBe(true);
    await store.write("us-119", [bill(1), bill(2)], 3);
    expect(chunkKeys(docs)).toEqual(["billIndex/us-119/chunks/3-0"]);
  });

  it("a failed delete only warns", async () => {
    const docs = fakeDocs();
    const store = createIndexStore(docs);
    await store.write("us-119", [bill(1)], 1);
    docs.delete = async () => { throw new Error("nope"); };
    await expect(store.write("us-119", [bill(1)], 2)).resolves.toBeUndefined();
    expect(logged.warn).toHaveBeenCalled();
  });

  it("a damaged meta logs a warning naming the index, and the next build proceeds and stores", async () => {
    const docs = fakeDocs();
    docs.data.set("billIndex/wi-2025", { builtAt: 1, count: "many", chunks: 1 });
    const store = createIndexStore(docs);
    const result = await buildWisconsin({ fetchText: fakeFetchText(threePages()), sleep: async () => {}, store, now: () => NOW }, 2025);
    expect(result.count).toBe(120);
    expect(JSON.stringify(logged.warn.mock.calls)).toMatch(/wi-2025/);
    expect((await store.read("wi-2025"))?.bills).toHaveLength(120);
  });
});
