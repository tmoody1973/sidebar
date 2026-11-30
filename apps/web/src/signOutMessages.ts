// What the reader is told after signing out. Kept apart from services.ts (which opens Firebase) so the e2e fake can share the words.
// NEW WORDING (owner request, 2026-11-30).
export const SIGNED_OUT = "Signed out. Bills you saved with Google are still in that account; sign in again to see them.";
export const SIGNED_OUT_NO_SESSION = "Signed out. Could not start a new session; check your connection and reload the page.";
export const SIGN_OUT_FAILED = "Could not sign out. Check your connection and try again.";
