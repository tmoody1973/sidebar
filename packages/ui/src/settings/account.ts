// What the Account and data card needs from the page that hosts it (website or extension). Task 4 fills in the card.
export type DeleteResult = { kind: "done" } | { kind: "offline" } | { kind: "relogin" } | { kind: "failed" };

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
