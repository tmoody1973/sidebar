// Every word on the landing page. Edit wording here; LandingPage.tsx only lays it out.
// Each claim is traceable to the repo: the report at .superpowers/sdd/landing/report.md lists file and line for each.
// The page is a transcript of a "sidebar" (a private conversation at the bench): every h2 is a question,
// and the first sentence of every answer is the whole answer, so a reader can skim the bold lines alone.

export const HERO = {
  title: "The law behind the news, read privately.",
  sentence:
    "Sidebar is a Chrome extension and a website that show the bills behind a news story: what each one is, where it stands and who sponsors it, from the official record. The article is read on your computer unless you approve sending it to the cloud.",
  primary: "Open the app",
  secondary: "Install the extension",
  name: "Why “Sidebar”? In a courtroom, a sidebar is a private conversation at the bench. This one happens in a side panel.",
} as const;

export const NAV = { label: "Site links", judges: "For judges", code: "Code on GitHub" } as const;

export type Route = {
  kind: "on-device" | "cloud" | "lookup";
  /** The badges shown on the lane; a lane that starts on the device and may end in the cloud shows both. */
  badges: ("on-device" | "cloud" | "lookup")[];
  what: string;
  /** The node on this computer, or null when the route skips the model (a bill number is found by code). */
  device: string | null;
  /** The gate drawn at the edge of the computer, or null when nothing waits there. */
  gate: string | null;
  /** Where it goes outside, or null when it is not sent. */
  outside: string | null;
  /** The way out exists only as an exception (no on-device model), so it is drawn dashed. */
  exception?: boolean;
  detail: string;
};

export const ROUTES = {
  caption: "Where each kind of text goes. Every request on these routes is written to the privacy ledger.",
  here: "This computer",
  there: "Outside it",
  edge: "Edge of your computer",
  lanes: [
    {
      kind: "on-device",
      badges: ["on-device"],
      what: "Article text",
      device: "Gemini Nano",
      gate: "Your yes",
      outside: "Gemini, cloud",
      exception: true,
      detail:
        "Gemini Nano reads it inside Chrome, on this computer. If this computer has no on-device model, Sidebar can send the sentences around each bill number to the cloud, only after you approve that one article. It asks every time.",
    },
    {
      kind: "cloud",
      badges: ["on-device", "cloud"],
      what: "Public bill text",
      device: "Gemini Nano",
      gate: "Your yes",
      outside: "Gemini, cloud",
      detail:
        "The official summary is rewritten in plain language on the device when it fits. A summary too long for it goes to Gemini in the cloud only after you say yes.",
    },
    {
      kind: "lookup",
      badges: ["lookup"],
      what: "Bill number",
      device: null,
      gate: null,
      outside: "Official records",
      detail:
        "Code finds it in the story and Sidebar's server asks Congress.gov or Open States for the record. Status, sponsor and dates come from there, never from the model.",
    },
  ] satisfies Route[],
} as const;

export type Step = { title: string; body: string };

export const HOW = {
  id: "how",
  question: "What happens when you open Sidebar on a story?",
  answer: "Code finds the bill numbers, the on-device model sorts them, code fetches the official record, and the on-device model checks that the record fits the story.",
  steps: [
    { title: "You press Read this article.", body: "Nothing on the page is read before you do." },
    { title: "Code scans the whole story for bill numbers.", body: "Patterns such as “H.R. 5408” or “AB 840”. A regular expression cannot invent a number." },
    {
      title: "Gemini Nano sorts each number in context, on your computer.",
      body: "In one ask, it reads only the sentences around each number and says whether it is a U.S. bill, a Wisconsin bill, another state's bill or not a bill at all.",
    },
    { title: "Sidebar's server fetches the official record.", body: "Only the bill number is sent in the request. A number with no matching official record is dropped, never shown." },
    {
      title: "Gemini Nano checks that the official record fits the story.",
      body: "It is a vote: asked twice with the answer order rotated, a third time to break a tie. No majority means no card: a missed card, never a wrong one.",
    },
    {
      title: "The card shows official facts and a plain-language summary.",
      body: "The summary carries a badge saying where it was written: On-device or Cloud. Under the cards, one line says what left: “Article text sent: none.”",
    },
  ] satisfies Step[],
  related: {
    title: "No bill number in the story?",
    body: "Press Look for related bills and tick where to search: Congress, the Wisconsin Legislature or both. The on-device model picks a few search words and up to two official policy areas. Only those, plus the member ID numbers of lawmakers it recognizes, leave your computer. Sidebar's server matches them against its nightly index of official bill descriptions and subject headings, and searches Congress.gov or Open States directly when the index is not available. The headline and the article never leave, unless you approve the separate cloud step. The on-device model judges each bill found; code writes every reason from facts, such as a sponsor who is named in the story. Each card says “Related because”, never that it is the bill.",
  },
} as const;

export type ModeRow = { reads: string; fn: string; mode: string; where: "on-device" | "cloud" | "both"; when: string };

export const HYBRID = {
  id: "hybrid",
  question: "Where does each model call run?",
  answer: "Private text runs only on the device. Public text runs on the device first and in the cloud only with your consent.",
  intro: "Every model call goes through the Firebase AI Logic client SDK, imported in one package. These are the calls, with the inference mode each one sets.",
  columns: { reads: "What the model reads", fn: "Function", mode: "Inference mode", where: "Runs on", when: "When" },
  rows: [
    { reads: "The sentences around each bill number in the article", fn: "checkCandidates, checkTitleFits", mode: "ONLY_ON_DEVICE", where: "on-device", when: "Every read" },
    { reads: "The headline and start of a story with no bill number", fn: "findIssues, judgeRelatedMany", mode: "ONLY_ON_DEVICE", where: "on-device", when: "After you press Look for related bills" },
    { reads: "A bill's public official summary", fn: "summarizeOfficial", mode: "ONLY_ON_DEVICE", where: "on-device", when: "Bill cards in the panel" },
    { reads: "A public official summary too long for the device, or a browser without it", fn: "summarizeOfficialHybrid", mode: "PREFER_ON_DEVICE or ONLY_IN_CLOUD", where: "both", when: "Only after you consent" },
    { reads: "Article sentences, when this computer has no on-device model", fn: "cloudReader(approval)", mode: "ONLY_IN_CLOUD", where: "cloud", when: "Only with an approval from “Send article text”, one article at a time" },
  ] satisfies ModeRow[],
  whereLabel: { "on-device": "On-device", cloud: "Cloud", both: "On-device or Cloud" },
  notes: [
    "A guard runs before every on-device call: if Chrome's model is missing or not ready, the call is refused and nothing is sent. The SDK would otherwise fall back to the cloud on its own.",
    "The On-device or Cloud badge comes from the SDK's own report of where each answer was made (inferenceSource), and that report is written to the ledger.",
    "The code that can send article text to the cloud refuses to run without an approval created by the reader's button press. The approval covers one step, and “On-device only” mode refuses it.",
  ],
  more: "The full table, with every input and call site, is in the README",
} as const;

export const LEDGER = {
  id: "ledger",
  question: "How do I know what left my computer?",
  answer: "Every model call and every request Sidebar's code makes is a row in a ledger kept on your device, saying exactly what was sent.",
  caption: "Example rows, in the exact wording Sidebar writes them",
  columns: { task: "Task", where: "Ran where", sent: "What left this device" },
  rows: [
    { task: "Check bill numbers in context", where: "on-device", sent: "Nothing" },
    { task: "Check the official title fits (ask 1 of up to 3, answers rotated)", where: "on-device", sent: "Nothing" },
    { task: "Fetch official record", where: "lookup", sent: "Bill number: H.R. 1, 119th Congress. Sidebar's server then asked Congress.gov for this bill." },
    { task: "Plain-language summary", where: "cloud", sent: "Public official summary of H.R. 1 (167166 characters)" },
  ] as const,
  total: "Article text sent: none.",
  limit: "What it does not list: Firebase's own background traffic, such as keeping you signed in.",
  action: "Open the privacy ledger",
} as const;

export const GOOGLE = {
  id: "google",
  question: "Which Google technology does it use, and for what?",
  answer: "Firebase AI Logic is the only way Sidebar reaches a model. The rest of Firebase keeps facts official, keys on the server and saved bills minimal.",
  items: [
    { name: "Firebase AI Logic", job: "The client SDK behind every model call. Sidebar sets the inference mode for each call, so the SDK runs it on the device or in the cloud." },
    { name: "Gemini Nano in Chrome", job: "The on-device model, through Chrome's built-in AI. It reads the article and checks each bill number." },
    { name: "Gemini 3.5 Flash-Lite", job: "The cloud model (gemini-3.5-flash-lite), used only after the reader consents." },
    { name: "Cloud Functions for Firebase", job: "Look up official records, search for related bills, build a nightly index of official bill descriptions, and issue App Check tokens. API keys stay on the server, in Secret Manager." },
    { name: "Cloud Firestore", job: "Holds your docket. Security rules accept only a bill ID, when you saved it and the last action you saw, never an article title." },
    { name: "Firebase Authentication", job: "An anonymous account first, so nothing needs a sign-up; Google sign-in on the website." },
    { name: "Firebase App Check", job: "Every cloud model call carries a token: reCAPTCHA Enterprise on the website; in the extension, a token from Sidebar's own Cloud Function. Not yet enforced on Firestore and the data functions." },
    { name: "Firebase Remote Config", job: "In the extension: the prompts, the 24,000-character limit for on-device summaries and the cloud model's name, with built-in defaults when it cannot load. The website uses the defaults." },
    { name: "Firebase Hosting", job: "Serves the website at sidebar-law.web.app." },
  ],
} as const;

export const TRY = {
  id: "try",
  question: "How do I try it in three minutes?",
  answer: "Open the website, then load the extension in Google Chrome on a desktop or laptop.",
  web: {
    title: "The website",
    body: "Your docket of saved bills, bill pages with a timeline and sponsors, and the privacy ledger. On the website, summaries are written on your device where Chrome provides the model; anywhere else it asks before using the cloud.",
  },
  extension: {
    title: "The extension",
    status: "Not in the Chrome Web Store yet. Download it ready to load; nothing to build.",
    needs: "Needs Google Chrome 139 or later on a desktop or laptop. The on-device model is a one-time download of about 4 GB and needs about 22 GB of free disk.",
    // The zip is written by `pnpm package:extension` and named after the manifest version (a test pins the two together).
    download: { label: "Download sidebar-extension-0.1.0.zip", href: "https://sidebar-law.web.app/download/sidebar-extension-0.1.0.zip" },
    steps: [
      "Unzip the file.",
      "In Chrome open chrome://extensions, turn on Developer mode, click Load unpacked and choose the unzipped folder.",
      "Pin Sidebar from the puzzle-piece menu, open a news story that cites a bill number, then click the Sidebar icon.",
      "The first time, click Get the on-device model, then Read this article. Without the model, the panel asks before using the cloud (below).",
    ],
    setup: { label: "Full install steps", href: "https://sidebar-law.web.app/setup" },
    fromSource: "Reviewing the code? Build it yourself and load apps/extension/dist instead:",
    commands: "pnpm install\npnpm -F extension build",
  },
  noModel: {
    title: "No on-device model on your computer? That is the hybrid design at work.",
    body: "Instead of a result, the panel shows a card titled “Use the cloud for this article?”. It names the article and says exactly what would be sent: the sentences around each bill number, with the headline and dateline. Press Send article text and the cloud reads that one article, or Stay on-device. The ledger counts one “Article text sent”, and the next article asks again. Looking for related bills asks separately: that step sends the headline and the first 6,000 characters of the article and, if bills are found, the headline and the first 2,500 characters again with their official titles.",
  },
  code: "Read the code",
} as const;

export const WHO = {
  id: "who",
  question: "Who is it for?",
  answer: "Anyone who reads about a bill and wants the record, without handing their reading to a server.",
  people: [
    {
      name: "Someone who follows the news",
      moment: "Reads a story about insulin prices and wonders whether anything will actually change.",
      gets: "One click shows whether the bill is real and where it stands, from the official record. What they read about politics stays on their computer.",
    },
    {
      name: "A journalist",
      moment: "Is finishing a story at 4 PM and needs one accurate sentence on where a bill stands, with a link.",
      gets: "The official record linked on every bill, and an “On-device only” switch in the extension that turns every cloud feature off.",
    },
    {
      name: "A student",
      moment: "Is writing a paper on health policy and needs the real bill and its path so far.",
      gets: "The official record, a five-stage timeline on each bill page and a docket of saved bills. Free and open source.",
    },
  ],
} as const;

export type Evidence = { figure: string; text: string; source: string; path: string };

export const EVIDENCE = {
  id: "evidence",
  question: "How well does it work, and how would I check?",
  answer: "On 19 test stories that cite bill numbers, read in real Chrome, it showed no wrong bill. It does miss some.",
  rows: [
    { figure: "0 wrong cards", text: "across 19 stories that cite bill numbers, federal and Wisconsin, run on Nov 28, 2026.", source: "docs/qa/voting-eval.md", path: "docs/qa/voting-eval.md" },
    { figure: "1 tie-break", text: "in 56 on-device decisions across 25 runs, covering bill-number and related-bill stories. Every other decision settled on its first two asks.", source: "docs/qa/voting-eval.md", path: "docs/qa/voting-eval.md" },
    { figure: "2 of 5", text: "bills shown for one story that cited five Wisconsin bills. Across the 19 stories, 6 expected bills were missed. The design prefers a missed card to a wrong one.", source: "docs/qa/voting-eval.md", path: "docs/qa/voting-eval.md" },
    { figure: "26 tests", text: "cover the database rules, including that a saved bill takes only a bill ID and three tracking fields and refuses anything else, and that one reader cannot read another's topic watches.", source: "rules-test/rules.test.ts", path: "rules-test/rules.test.ts" },
    { figure: "5 of 55", text: "on-topic bills were found for eleven stories with no bill number by the earlier related-bills search. The index of official descriptions is built to raise that; it has not been re-measured yet.", source: "docs/decisions/024", path: "docs/decisions/024-related-bills-from-an-index-of-official-descriptions.md" },
  ] satisfies Evidence[],
  neutral: {
    title: "Neutral by design.",
    body: "The same layout for every bill and lawmaker. No party colours, no scores, no rankings, no true-or-false verdicts. It says “related because” and points you to the official text.",
  },
  sourceLabel: "Source",
} as const;

export const COVERAGE = {
  id: "coverage",
  question: "What does it cover today?",
  answer: "The U.S. Congress and the Wisconsin Legislature.",
  builtTitle: "Works today",
  built: [
    "Bill cards for a story that cites a bill number",
    "Related bills for a story with no bill number",
    "A docket of saved bills that shows what changed",
    "Bill pages with a timeline, sponsors and a plain-language summary",
    "The privacy ledger, in the extension and on the website",
    "“On-device only” mode in the extension",
    "Highlights inside the article",
    "Topic watches: follow an issue by a few words, checked every night",
  ],
  notBuiltTitle: "Not built yet",
  notBuilt: [
    "States other than Wisconsin",
    "Reading an image, such as a screenshot or a mailer",
    "“What this means for you”",
    "Asking questions about a bill",
    "Legislator records",
    "Client folders",
  ],
} as const;

export const FOOTER = {
  line: "Built for the Firebase #BuildHybridAI 2026 hackathon. Open source under the Apache 2.0 licence.",
  ledger: "Privacy ledger",
  code: "Code on GitHub",
} as const;

/** The order of the questions on the page. Tests check the h2s follow it. */
export const SECTIONS = [HOW, HYBRID, LEDGER, GOOGLE, TRY, WHO, EVIDENCE, COVERAGE] as const;
