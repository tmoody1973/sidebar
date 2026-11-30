import type { ReactNode } from "react";
import { Alert } from "@heroui/react";
import { BrandMark } from "../BrandMark";

export type NavKey = "docket" | "watches" | "ledger" | "settings";
export interface NavItem {
  key: NavKey;
  label: string;
  href: string;
}

// Design order and labels (mockups: Docket, Ledger, BillPage, Settings, Watches share this nav).
const LABELS: readonly { key: NavKey; label: string }[] = [
  { key: "docket", label: "Docket" },
  { key: "watches", label: "Topic watches" },
  { key: "ledger", label: "Privacy ledger" },
  { key: "settings", label: "Settings" },
];

export function navItems(hrefs: Record<NavKey, string>): NavItem[] {
  return LABELS.map(({ key, label }) => ({ key, label, href: hrefs[key] }));
}

export interface AppShellProps {
  current: NavKey | null;
  items: readonly NavItem[];
  note?: ReactNode;
  /** Website only: a quiet link to the install page, below the nav items. */
  extensionHref?: string;
  account?: ReactNode;
  message?: string | null;
  children: ReactNode;
}

// Quieter than the four items: not a fifth page, a way to the install steps. Website only (the extension's pages ARE the extension).
const EXTENSION_LINK =
  "mt-2 flex min-h-11 items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-[#475467] no-underline hover:text-[#163BA6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4FD8]";

const LINK =
  "flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[#344054] no-underline aria-[current=page]:bg-[#E3ECFF] aria-[current=page]:font-semibold aria-[current=page]:text-[#163BA6]";

// The design's left-navigation shell. Below 780 px (220 + 560) the flex-wrap puts the nav above the content, as designed.
export function AppShell({ current, items, extensionHref, note, account, message, children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-wrap bg-[#F6F7F9] text-[#101828]">
      <nav aria-label="Main" className="box-border flex flex-[1_1_220px] flex-col gap-1.5 border-r border-[#E4E7EC] bg-white px-4 py-6">
        <div className="flex items-center gap-2 px-3 pb-4 font-display text-xl font-semibold"><BrandMark />Sidebar</div>
        {items.map((item) => (
          <a key={item.key} href={item.href} aria-current={item.key === current ? "page" : undefined} className={LINK}>
            {item.label}
          </a>
        ))}
        {extensionHref && (
          <a href={extensionHref} className={EXTENSION_LINK}>
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 13h10" />
            </svg>
            Get the extension
          </a>
        )}
        {note}
        {account && <div className="mt-auto pt-6">{account}</div>}
      </nav>
      <main className="box-border flex min-w-0 flex-[999_1_560px] flex-col gap-5 px-10 py-8 max-sm:px-4 max-sm:py-6">
        {message && (
          <Alert role="status">
            <Alert.Content>
              <Alert.Description>{message}</Alert.Description>
            </Alert.Content>
          </Alert>
        )}
        {children}
      </main>
    </div>
  );
}
