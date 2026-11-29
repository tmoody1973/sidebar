// Matches a lawmaker named in a story to a member ID, on the device. Only the ID ever leaves.
// The list (members-us.ts) is generated from the public-domain congress-legislators data by scripts/build-members.mjs.

export interface Member {
  id: string; // Congress.gov bioguide ID
  first: string;
  last: string;
  nickname: string | null;
  full: string;
  chamber: "House" | "Senate";
  state: string;
}

const TITLES = /^(?:rep|reps|representative|sen|senator|congressman|congresswoman|del|delegate|mr|mrs|ms|dr)\.?\s+/;

function norm(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(TITLES, "")
    .replace(/\s+(?:jr|sr|ii|iii|iv)$/, "");
}

function keys(m: Member): string[] {
  return [`${m.first} ${m.last}`, m.full, ...(m.nickname ? [`${m.nickname} ${m.last}`] : [])].map(norm);
}

// A full name is required; chamber and state narrow it. Ambiguous → null, never a guess.
export function matchMember(members: readonly Member[], q: { name: string; chamber?: string | null; state?: string | null }): string | null {
  const name = norm(q.name);
  if (!name.includes(" ")) return null;
  const hits = members.filter(
    (m) => keys(m).includes(name) && (!q.chamber || q.chamber === m.chamber) && (!q.state || q.state.toUpperCase() === m.state),
  );
  return hits.length === 1 ? hits[0]!.id : null;
}
