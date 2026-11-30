// The official Congress.gov policy areas: the one broad heading each federal bill is filed under first.
// Offered as the choices a reader's device may name; the search refuses anything else.
export const POLICY_AREAS: readonly string[] = [
  "Agriculture and Food",
  "Animals",
  "Armed Forces and National Security",
  "Arts, Culture, Religion",
  "Civil Rights and Liberties, Minority Issues",
  "Commerce",
  "Congress",
  "Crime and Law Enforcement",
  "Economics and Public Finance",
  "Education",
  "Emergency Management",
  "Energy",
  "Environmental Protection",
  "Families",
  "Finance and Financial Sector",
  "Foreign Trade and International Finance",
  "Government Operations and Politics",
  "Health",
  "Housing and Community Development",
  "Immigration",
  "International Affairs",
  "Labor and Employment",
  "Law",
  "Native Americans",
  "Public Lands and Natural Resources",
  "Science, Technology, Communications",
  "Social Sciences and History",
  "Social Welfare",
  "Sports and Recreation",
  "Taxation",
  "Transportation and Public Works",
  "Water Resources Development",
];

/** Also occurs in the real archives; never offered as a choice and refused as a request value. */
export const KNOWN_POLICY_AREAS: readonly string[] = [...POLICY_AREAS, "Private Legislation"];
