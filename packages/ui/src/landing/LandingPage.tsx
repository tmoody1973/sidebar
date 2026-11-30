import type { ReactNode } from "react";
import { Link, buttonVariants } from "@heroui/react";
import { Badge } from "../Badge";
import { BrandMark } from "../BrandMark";
import { RouteFigure } from "./RouteFigure";
import { COVERAGE, EVIDENCE, FOOTER, GOOGLE, HERO, HOW, HYBRID, LEDGER, NAV, TRY, WHO } from "./copy";

// The landing page: what Sidebar is, how it uses hybrid inference, and how to try it.
// It is set as a transcript of a sidebar at the bench: each h2 is a question (Q.), each answer (A.) opens
// with one sentence that is the whole answer. No data fetching; all words live in ./copy.ts.

export interface LandingPageProps {
  /** The web app (docket). */
  appHref: string;
  /** Where to get the extension: the install steps on this page ("#try") until it is in the Chrome Web Store. */
  installHref: string;
  /** The public repository, without a trailing slash. */
  repoHref: string;
  /** The privacy ledger page. */
  ledgerHref: string;
}

// Page-only CSS: motion, selection and focus. Plain CSS so the page carries it wherever it is mounted.
const STYLE = `
.sb-landing ::selection { background: #C9D8FF; color: #101828; }
.sb-landing :focus-visible { outline: 2px solid #1F4FD8; outline-offset: 3px; border-radius: 6px; }
.sb-landing .sb-dark :focus-visible { outline-color: #FFFFFF; }
.sb-landing table { font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: no-preference) {
  .sb-draw { transform-origin: left center; animation: sb-draw 0.45s cubic-bezier(0.16, 1, 0.3, 1) both; }
  .sb-pop { animation: sb-pop 0.35s cubic-bezier(0.16, 1, 0.3, 1) both; }
  .sb-landing a { transition: background-color 150ms ease-out, color 150ms ease-out; }
}
@keyframes sb-draw { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes sb-pop { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
`;

const WRAP = "mx-auto w-full max-w-[1200px] px-5 sm:px-8 lg:px-10";
const PRIMARY = `${buttonVariants({ variant: "primary" })} inline-flex min-h-12 items-center justify-center rounded-lg px-5 text-[15px] font-semibold no-underline`;
const SECONDARY = `${buttonVariants({ variant: "secondary" })} inline-flex min-h-12 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white px-5 text-[15px] font-semibold text-[#101828] no-underline hover:bg-[#F6F7F9]`;
const INLINE = "font-medium text-[#1F4FD8] underline underline-offset-4 hover:text-[#163BA6]";
const MARK = "font-display text-lg md:text-[2.5rem] leading-none font-semibold tracking-[-0.02em]";

/** One exchange of the transcript: the question as an h2, the answer's first sentence, then the detail. */
function Exchange({ id, question, answer, dark = false, children }: { id: string; question: string; answer: string; dark?: boolean; children: ReactNode }) {
  const mark = dark ? "text-[#98A2B3]" : "text-[#667085]";
  return (
    <section id={id} aria-labelledby={`${id}-q`} className={`scroll-mt-6 py-14 sm:py-20 md:py-28 ${dark ? "sb-dark bg-[#101828] text-white" : "border-t border-[#E4E7EC]"}`}>
      <div className={`${WRAP} grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5 sm:grid-cols-[1.75rem_minmax(0,1fr)] sm:gap-x-3 md:grid-cols-[5rem_minmax(0,1fr)] md:gap-x-8`}>
        <span aria-hidden="true" className={`pt-1.5 md:pt-0 ${MARK} ${mark}`}>Q.</span>
        <h2 id={`${id}-q`} className="m-0 max-w-[24ch] font-display text-[clamp(1.75rem,1.2rem+1.7vw,2.625rem)] leading-[1.1] font-semibold tracking-[-0.025em] text-balance">
          {question}
        </h2>
        <span aria-hidden="true" className={`mt-6 pt-0.5 md:mt-8 md:pt-0 ${MARK} ${mark}`}>A.</span>
        <div className="mt-6 min-w-0 md:mt-8">
          <p className={`m-0 max-w-[60ch] text-[1.1875rem] leading-[1.5] font-semibold text-pretty ${dark ? "text-white" : "text-[#101828]"}`}>{answer}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </section>
  );
}

function Header({ repoHref }: { repoHref: string }) {
  const item = "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[#344054] no-underline hover:bg-[#E4E7EC]";
  return (
    <header className="bg-[#F6F7F9]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:font-semibold">
        Skip to content
      </a>
      <div className={`${WRAP} flex flex-wrap items-center justify-between gap-2 py-4`}>
        <span className="inline-flex items-center gap-2 font-display text-xl font-semibold tracking-[-0.01em] text-[#101828]"><BrandMark />Sidebar</span>
        <nav aria-label={NAV.label}>
          <ul className="m-0 flex list-none flex-wrap gap-1 p-0">
            <li><a className={item} href="#try">{NAV.judges}</a></li>
            <li><a className={item} href={repoHref}>{NAV.code}</a></li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

function Hero({ appHref, installHref }: Pick<LandingPageProps, "appHref" | "installHref">) {
  return (
    <section className="bg-[#F6F7F9] pt-10 pb-20 md:pt-16 md:pb-28">
      <div className={`${WRAP} grid items-start gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16`}>
        <div className="flex flex-col gap-7 lg:pt-6">
          <h1 className="m-0 font-display text-[clamp(2.625rem,1.6rem+3.3vw,4.5rem)] leading-[1.02] font-semibold tracking-[-0.035em] text-balance text-[#101828]">
            {HERO.title}
          </h1>
          <p className="m-0 max-w-[46ch] text-lg leading-[1.55] text-pretty text-[#344054]">{HERO.sentence}</p>
          <div className="flex flex-wrap gap-3">
            <a className={PRIMARY} href={appHref}>{HERO.primary}</a>
            <a className={SECONDARY} href={installHref}>{HERO.secondary}</a>
          </div>
          <p className="m-0 max-w-[46ch] border-t border-[#D0D5DD] pt-5 text-sm leading-relaxed text-[#475467]">{HERO.name}</p>
        </div>
        <RouteFigure />
      </div>
    </section>
  );
}

function How() {
  return (
    <Exchange {...HOW}>
      <ol className="m-0 list-none border-b border-[#E4E7EC] p-0">
        {HOW.steps.map((s, i) => (
          <li key={s.title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 border-t border-[#E4E7EC] py-5 lg:grid-cols-[2rem_minmax(0,2fr)_minmax(0,3fr)] lg:gap-x-8">
            <span aria-hidden="true" className="font-display text-lg leading-snug font-semibold text-[#101828]">{i + 1}</span>
            <p className="m-0 leading-snug font-semibold text-[#101828]">{s.title}</p>
            <p className="col-start-2 mt-1.5 mb-0 max-w-[60ch] leading-relaxed text-[#344054] lg:col-start-3 lg:mt-0">{s.body}</p>
          </li>
        ))}
      </ol>
      <div className="mt-10 max-w-[68ch] rounded-xl bg-[#F6F7F9] p-6">
        <h3 className="m-0 text-base font-semibold text-[#101828]">{HOW.related.title}</h3>
        <p className="mt-2 mb-0 leading-relaxed text-[#344054]">{HOW.related.body}</p>
      </div>
    </Exchange>
  );
}

function WhereBadges({ where }: { where: (typeof HYBRID.rows)[number]["where"] }) {
  if (where === "both") return <span className="flex flex-wrap gap-1"><Badge kind="on-device" /><Badge kind="cloud" /></span>;
  return <Badge kind={where} />;
}

function Hybrid({ repoHref }: { repoHref: string }) {
  const c = HYBRID.columns;
  return (
    <Exchange {...HYBRID}>
      <p className="m-0 max-w-[68ch] leading-relaxed text-[#344054]">{HYBRID.intro}</p>
      <div tabIndex={0} role="group" aria-label="Inference modes table, scrolls sideways on small screens" className="mt-6 overflow-x-auto rounded-xl border border-[#E4E7EC]">
        <table className="w-full min-w-[820px] border-collapse text-left text-sm">
          <caption className="sr-only">Every model call and the inference mode it sets</caption>
          <thead className="bg-[#F6F7F9] text-xs font-semibold text-[#475467]">
            <tr>
              {[c.reads, c.fn, c.mode, c.where, c.when].map((h) => <th key={h} scope="col" className="px-4 py-3">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {HYBRID.rows.map((r) => (
              <tr key={r.fn} className="border-t border-[#E4E7EC] align-top">
                <th scope="row" className="px-4 py-3.5 font-medium text-[#101828]">{r.reads}</th>
                <td className="px-4 py-3.5 font-mono text-[13px] text-[#344054]">{r.fn}</td>
                <td className="px-4 py-3.5 font-mono text-[13px] font-semibold text-[#101828]">{r.mode}</td>
                <td className="px-4 py-3.5 whitespace-nowrap"><WhereBadges where={r.where} /></td>
                <td className="px-4 py-3.5 text-[#344054]">{r.when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-8 grid list-none gap-5 p-0 md:grid-cols-3">
        {HYBRID.notes.map((n) => <li key={n} className="border-t-2 border-[#101828] pt-3 text-[15px] leading-relaxed text-[#344054]">{n}</li>)}
      </ul>
      <p className="mt-8 mb-0">
        <Link className={INLINE} href={`${repoHref}#where-firebase-ai-logic-runs`}>{HYBRID.more}</Link>
      </p>
    </Exchange>
  );
}

function Ledger({ ledgerHref }: { ledgerHref: string }) {
  const c = LEDGER.columns;
  return (
    <Exchange {...LEDGER} dark>
      <div tabIndex={0} role="group" aria-label="Example ledger rows, scroll sideways on small screens" className="overflow-x-auto rounded-xl border border-white/15">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <caption className="px-5 pt-4 pb-1 text-left text-xs font-medium text-[#D0D5DD]">{LEDGER.caption}</caption>
          <thead className="text-xs font-semibold text-[#D0D5DD]">
            <tr>
              {[c.task, c.where, c.sent].map((h) => <th key={h} scope="col" className="px-5 py-3">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {LEDGER.rows.map((r) => (
              <tr key={r.task} className="border-t border-white/10 align-top">
                <td className="px-5 py-3.5 font-medium text-white">{r.task}</td>
                <td className="px-5 py-3.5 whitespace-nowrap"><Badge kind={r.where} /></td>
                <td className="px-5 py-3.5 text-[#E4E7EC]">{r.sent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-8 mb-0 font-display text-[clamp(1.5rem,1.1rem+1.2vw,2rem)] font-semibold tracking-[-0.02em] text-white">{LEDGER.total}</p>
      <p className="mt-3 mb-0 max-w-[60ch] text-[15px] leading-relaxed text-[#D0D5DD]">{LEDGER.limit}</p>
      <a className={`${PRIMARY} mt-8`} href={ledgerHref}>{LEDGER.action}</a>
    </Exchange>
  );
}

function Google() {
  return (
    <Exchange {...GOOGLE}>
      <dl className="m-0 grid border-b border-[#E4E7EC] md:grid-cols-2 md:gap-x-10">
        {GOOGLE.items.map((g) => (
          <div key={g.name} className="border-t border-[#E4E7EC] py-5">
            <dt className="font-display text-lg font-semibold tracking-[-0.01em] text-[#101828]">{g.name}</dt>
            <dd className="mt-1.5 ml-0 max-w-[56ch] leading-relaxed text-[#344054]">{g.job}</dd>
          </div>
        ))}
      </dl>
    </Exchange>
  );
}

function Try({ appHref, repoHref }: Pick<LandingPageProps, "appHref" | "repoHref">) {
  return (
    <Exchange {...TRY}>
      <div className="grid gap-10 md:grid-cols-2">
        <div className="flex flex-col items-start gap-4">
          <h3 className="m-0 font-display text-xl font-semibold text-[#101828]">{TRY.web.title}</h3>
          <p className="m-0 max-w-[52ch] leading-relaxed text-[#344054]">{TRY.web.body}</p>
          <a className={PRIMARY} href={appHref}>{HERO.primary}</a>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <h3 className="m-0 font-display text-xl font-semibold text-[#101828]">{TRY.extension.title}</h3>
          <p className="m-0 text-sm leading-relaxed text-[#475467]">{TRY.extension.needs}</p>
          <p className="m-0 leading-relaxed text-[#344054]">{TRY.extension.status}</p>
          <a className={`${PRIMARY} self-start`} href={TRY.extension.download.href} download>{TRY.extension.download.label}</a>
          <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 leading-relaxed text-[#344054] marker:font-semibold marker:text-[#101828]">
            {TRY.extension.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
          <Link className={`${INLINE} self-start`} href={TRY.extension.setup.href}>{TRY.extension.setup.label}</Link>
          <p className="m-0 text-sm leading-relaxed text-[#475467]">{TRY.extension.fromSource}</p>
          <pre className="m-0 overflow-x-auto rounded-lg border border-[#E4E7EC] bg-[#F6F7F9] px-4 py-3 font-mono text-[13px] leading-relaxed text-[#101828]"><code>{TRY.extension.commands}</code></pre>
          <Link className={`${INLINE} self-start`} href={repoHref}>{TRY.code}</Link>
        </div>
      </div>
      <div className="mt-10 rounded-xl bg-[#FDF0E1] p-6 text-[#7A3A05] md:p-7">
        <h3 className="m-0 text-base font-semibold">{TRY.noModel.title}</h3>
        <p className="mt-3 mb-0 max-w-[72ch] leading-relaxed">{TRY.noModel.body}</p>
      </div>
    </Exchange>
  );
}

function Who() {
  return (
    <Exchange {...WHO}>
      <div className="grid gap-8 md:grid-cols-3">
        {WHO.people.map((p) => (
          <div key={p.name} className="border-t-2 border-[#101828] pt-4">
            <h3 className="m-0 font-display text-xl font-semibold tracking-[-0.01em] text-[#101828]">{p.name}</h3>
            <p className="mt-3 mb-0 leading-relaxed text-[#475467]">{p.moment}</p>
            <p className="mt-3 mb-0 leading-relaxed text-[#101828]">{p.gets}</p>
          </div>
        ))}
      </div>
    </Exchange>
  );
}

function Evidence({ repoHref }: { repoHref: string }) {
  return (
    <Exchange {...EVIDENCE}>
      <ul className="m-0 list-none border-b border-[#E4E7EC] p-0">
        {EVIDENCE.rows.map((r) => (
          <li key={r.figure} className="grid gap-x-8 gap-y-1 border-t border-[#E4E7EC] py-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-baseline">
            <p className="m-0 max-w-[64ch] leading-relaxed text-[#344054]">
              <span className="font-display text-[1.375rem] font-semibold tracking-[-0.01em] text-[#101828]">{r.figure}</span> {r.text}
            </p>
            <Link className="inline-flex min-h-11 items-center font-mono text-[13px] text-[#1F4FD8] underline underline-offset-4 hover:text-[#163BA6]" href={`${repoHref}/blob/main/${r.path}`}>
              <span className="sr-only">{EVIDENCE.sourceLabel}: </span>{r.source}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8 mb-0 max-w-[68ch] leading-relaxed text-[#344054]">
        <strong className="font-semibold text-[#101828]">{EVIDENCE.neutral.title}</strong> {EVIDENCE.neutral.body}
      </p>
    </Exchange>
  );
}

function Coverage() {
  return (
    <Exchange {...COVERAGE}>
      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <h3 id="sb-built" className="m-0 font-display text-xl font-semibold text-[#101828]">{COVERAGE.builtTitle}</h3>
          <ul aria-labelledby="sb-built" className="mt-4 mb-0 flex list-disc flex-col gap-2 pl-5 leading-relaxed text-[#344054]">
            {COVERAGE.built.map((b) => <li key={b}>{b}</li>)}
          </ul>
        </div>
        <div>
          <h3 id="sb-not-built" className="m-0 font-display text-xl font-semibold text-[#101828]">{COVERAGE.notBuiltTitle}</h3>
          <ul aria-labelledby="sb-not-built" className="mt-4 mb-0 flex list-disc flex-col gap-2 pl-5 leading-relaxed text-[#475467]">
            {COVERAGE.notBuilt.map((b) => <li key={b}>{b}</li>)}
          </ul>
        </div>
      </div>
    </Exchange>
  );
}

export function LandingPage({ appHref, installHref, repoHref, ledgerHref }: LandingPageProps) {
  return (
    <div className="sb-landing min-h-screen bg-white font-sans text-[#101828] antialiased">
      <style>{STYLE}</style>
      <Header repoHref={repoHref} />
      <main id="main">
        <Hero appHref={appHref} installHref={installHref} />
        <How />
        <Hybrid repoHref={repoHref} />
        <Ledger ledgerHref={ledgerHref} />
        <Google />
        <Try appHref={appHref} repoHref={repoHref} />
        <Who />
        <Evidence repoHref={repoHref} />
        <Coverage />
      </main>
      <footer className="bg-[#F6F7F9] py-10">
        <div className={`${WRAP} flex flex-wrap items-center justify-between gap-4 text-sm text-[#475467]`}>
          <p className="m-0 flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-2 font-display font-semibold text-[#101828]"><BrandMark />Sidebar</span> · {FOOTER.line}</p>
          <div className="flex flex-wrap gap-1">
            <a className="inline-flex min-h-11 items-center rounded-lg px-3 font-medium text-[#344054] hover:bg-[#E4E7EC]" href={ledgerHref}>{FOOTER.ledger}</a>
            <a className="inline-flex min-h-11 items-center rounded-lg px-3 font-medium text-[#344054] hover:bg-[#E4E7EC]" href={repoHref}>{FOOTER.code}</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
