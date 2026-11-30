// What the Account and data card needs from the page that hosts it (website or extension). Task 4 fills in the card.
// failed.stage says how far it got, so the sentence shown matches what really happened:
//   none: nothing was deleted. partial: some of the account's data may be gone, this computer untouched.
//   relogin: a Google account whose confirmation was not completed. anonymous-left: an anonymous account that could not be removed (it is empty).
//   local: the account's data is gone but this computer's data could not be cleared. account: all data is gone, the sign-in account is not.
export type FailedStage = "none" | "partial" | "local" | "account";
export type DeleteResult = { kind: "done" } | { kind: "offline" } | { kind: "relogin" } | { kind: "anonymous-left" } | { kind: "failed"; stage: FailedStage };

export interface AccountProps {
  // The website's signed-in state; null on the extension, which has no Google sign-in of its own (decision D8a).
  user: { email: string | null; hasGoogle: boolean } | null;
  signInWithGoogle: (() => void) | null;
  // Website only, shown while signed in with Google. Null in the extension (it has no Google sign-in).
  signOut: (() => void) | null;
  openOnTheWeb: (() => void) | null;
  exportData(): Promise<string>;
  deleteEverything(): Promise<DeleteResult>;
  // Called once everything is deleted: the host moves to the docket with "Everything was deleted."
  onDeleted(): void;
}
