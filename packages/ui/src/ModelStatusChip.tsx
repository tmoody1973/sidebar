import type { ModelStatus } from "@sidebar/ai";

// Header chip: always visible, always a word, never colour alone.
const TEXT: Record<ModelStatus | "preparing" | "checking", string> = {
  checking: "Checking the on-device model",
  available: "On-device model ready",
  downloadable: "On-device model not downloaded",
  downloading: "On-device model downloading",
  preparing: "Getting the model ready",
  unavailable: "This computer cannot run the on-device model",
  "no-interface": "Sidebar needs Google Chrome",
};

export function modelStatusText(status: ModelStatus | "preparing" | "checking"): string {
  return TEXT[status];
}

export function ModelStatusChip({ status }: { status: ModelStatus | "preparing" | "checking" }) {
  const ready = status === "available";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${ready ? "bg-[#E3F4EE] text-[#0B6B50]" : "bg-[#F0F2F5] text-[#344054]"}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${ready ? "bg-[#0B6B50]" : "bg-[#475467]"}`} />
      {TEXT[status]}
    </span>
  );
}
