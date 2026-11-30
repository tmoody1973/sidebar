import { useState } from "react";
import { AlertDialog, Button } from "@heroui/react";
import { downloadText } from "../download";
import type { AccountProps, DeleteResult } from "./account";
import type { SettingsScope } from "./SettingsPage";

const BUTTON = "h-11 min-h-11 rounded-lg px-[14px] text-sm font-semibold";
const PRIMARY = `${BUTTON} border-none bg-[#1F4FD8] text-white`;
const SECONDARY = `${BUTTON} border border-[#D0D5DD] bg-white text-[#101828]`;
const DANGER = `${BUTTON} border border-[#B42318] bg-white text-[#B42318]`;

// Wording: the design's line for a signed-out website; the rest is NEW WORDING for the owner to review (plan 2A, D8a).
const LINE_SIGNED_OUT = "Using Sidebar without signing in. Sign in to sync your docket across devices.";
const LINE_EXTENSION = "This extension uses Sidebar without signing in. Sign in with Google on the website.";
const EXPORT_PENDING = "Preparing your file…";
const EXPORT_FAILED = "Could not prepare your file. Nothing was sent.";
const deleteBody = (scope: SettingsScope) =>
  `This deletes your saved bills, your topic watches and your Sidebar account, and the settings and privacy ledger this ${scope === "website" ? "website" : "extension"} keeps on this computer. ` +
  `${scope === "website" ? "If you opened this website from the extension, the extension uses the same account. " : ""}` +
  "This cannot be undone. The privacy ledger is cleared as part of this; if Google asks you to confirm it is you, that one request is recorded. Use Export my data first if you want a copy.";
const DELETE_MESSAGES = {
  offline: "You are offline. Nothing was deleted.",
  relogin: "Your saved bills, topic watches and this computer's Sidebar data are deleted, apart from one privacy ledger row recording the request to Google to confirm it is you. Google needs that confirmation before the account itself can go: press Delete everything again and confirm when asked.",
  "anonymous-left": "Your saved bills, topic watches and this computer's Sidebar data were deleted. An empty anonymous account remains; it holds no data.",
  none: "Could not delete everything. Nothing was deleted. Try again.",
  partial: "Could not delete everything. Some of your saved bills and topic watches may already be deleted, and nothing on this computer was changed. Press Delete everything again to finish.",
  local: "Your saved bills, topic watches and account record are deleted, but the settings and privacy ledger on this computer may not be fully cleared. Press Delete everything again.",
  account: "Your saved bills, topic watches and this computer's Sidebar data are deleted (if Google was asked to confirm it is you, that one request is still in the privacy ledger), but the account itself could not be deleted. Check your connection, then press Delete everything again.",
  unknown: "Something went wrong, and Sidebar cannot tell how much was deleted. Press Delete everything again.",
} as const;

const pad = (n: number) => String(n).padStart(2, "0");
const fileDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// mockups/Settings.dc.html lines 65-73: Account and data. Export and Delete work on this copy's data (website or extension).
export function AccountData({ scope, account, now = () => new Date() }: { scope: SettingsScope; account: AccountProps; now?: () => Date }) {
  const [exportState, setExportState] = useState<"idle" | "pending" | "failed">("idle");
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);
  const googleUser = account.user?.hasGoogle ? account.user : null;

  const line = scope === "extension" ? LINE_EXTENSION : googleUser ? `Signed in as ${googleUser.email ?? "your Google account"}.` : LINE_SIGNED_OUT;

  const runExport = async () => {
    setExportState("pending");
    try {
      const text = await account.exportData();
      downloadText(`sidebar-my-data-${fileDate(now())}.json`, text, "application/json");
      setExportState("idle");
    } catch (error) {
      console.error("Could not prepare the export", error);
      setExportState("failed");
    }
  };

  const runDelete = async () => {
    setDeleting(true);
    let result: DeleteResult | null;
    try {
      result = await account.deleteEverything();
    } catch (error) {
      console.error("Delete everything failed", error);
      result = null;
    }
    setDeleting(false);
    setConfirming(false);
    if (result?.kind === "done") account.onDeleted();
    else setDeleteMessage(result === null ? DELETE_MESSAGES.unknown : DELETE_MESSAGES[result.kind === "failed" ? result.stage : result.kind]);
  };

  return (
    <section aria-labelledby="account-heading" className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-[1_1_300px]">
          <h2 id="account-heading" className="text-[17px] font-semibold">Account and data</h2>
          <p className="mt-1 text-sm text-[#475467]">{line}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {scope === "extension" && account.openOnTheWeb && <Button variant="primary" className={PRIMARY} onPress={account.openOnTheWeb}>Open on the web</Button>}
          {scope === "website" && !googleUser && account.signInWithGoogle && <Button variant="primary" className={PRIMARY} onPress={account.signInWithGoogle}>Sign in with Google</Button>}
          {scope === "website" && googleUser && account.signOut && <Button variant="secondary" className={SECONDARY} onPress={account.signOut}>Sign out</Button>}
          <Button variant="secondary" className={SECONDARY} isDisabled={exportState === "pending"} onPress={() => void runExport()}>Export my data</Button>
          <Button variant="outline" className={DANGER} onPress={() => (setDeleteMessage(null), setConfirming(true))}>Delete everything</Button>
        </div>
      </div>
      <p role="status" className="min-h-4 text-[13px] text-[#475467]">{exportState === "pending" ? EXPORT_PENDING : ""}</p>
      {exportState === "failed" && <p role="alert" className="text-[13px] text-[#B42318]">{EXPORT_FAILED}</p>}
      {deleteMessage && <p role="alert" className="text-[13px] text-[#B42318]">{deleteMessage}</p>}

      <AlertDialog.Backdrop isOpen={confirming} onOpenChange={(open) => !open && !deleting && setConfirming(false)}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[480px]">
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading className="font-display text-xl font-semibold">Delete everything?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p className="text-sm text-[#344054]">{deleteBody(scope)}</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button variant="secondary" isDisabled={deleting} onPress={() => setConfirming(false)} className="h-11 min-h-11">Cancel</Button>
              <Button variant="danger" isPending={deleting} onPress={() => void runDelete()} className="h-11 min-h-11 bg-[#B42318] font-semibold text-white">Delete everything</Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </section>
  );
}
