import { useCallback, useEffect, useRef, useState } from "react";
import type { ModelStatus } from "@sidebar/ai";

export type SetupStatus = ModelStatus | "checking" | "preparing" | "failed";
export interface ModelSetupDeps {
  getStatus(): Promise<ModelStatus>;
  prepare(onProgress: (fraction: number) => void): Promise<void>;
}

const POLL_MS = 3000;
export const REQUIREMENTS_URL = "https://developer.chrome.com/docs/ai/prompt-api#hardware-requirements";

// The on-device model's setup, in one place for the panel, Settings and Onboarding. Chrome requires the download to
// follow a click, so download() is only ever called from a button. "available" comes only from Chrome's own answer.
export function useModelSetup(deps: ModelSetupDeps) {
  const [status, setStatus] = useState<SetupStatus>("checking");
  const [percent, setPercent] = useState<number | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const alive = useRef(true);
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const check = useCallback(() => {
    setStatus("checking");
    setCheckFailed(false);
    depsRef.current
      .getStatus()
      .then((next) => alive.current && setStatus(next))
      .catch((error: unknown) => {
        console.error("Model status check failed", error);
        if (!alive.current) return;
        setCheckFailed(true);
        setStatus("failed");
      });
  }, []);

  useEffect(() => {
    alive.current = true;
    check();
    return () => {
      alive.current = false;
    };
  }, [check]);

  // The page may have been reopened mid-download: keep asking Chrome while it downloads or gets ready.
  useEffect(() => {
    if (status !== "downloading" && status !== "preparing") return;
    const timer = setInterval(() => {
      depsRef.current
        .getStatus()
        .then((next) => {
          if (alive.current && (next === "available" || next === "unavailable" || next === "no-interface")) setStatus(next);
        })
        .catch((error: unknown) => console.error("Model status check failed", error));
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [status]);

  const download = useCallback(() => {
    setStatus("downloading");
    setPercent(null);
    setCheckFailed(false);
    const settle = async (failed: boolean) => {
      try {
        const next = await depsRef.current.getStatus();
        if (alive.current) setStatus(failed && next !== "available" && next !== "downloading" ? "failed" : next);
      } catch (error) {
        console.error("Model status check failed", error);
        if (alive.current) setStatus(failed ? "failed" : "downloadable");
      }
    };
    depsRef.current
      .prepare((fraction) => {
        if (!alive.current) return;
        setPercent(Math.round(Math.min(1, Math.max(0, fraction)) * 100));
        if (fraction >= 1) setStatus("preparing");
      })
      .then(() => settle(false), (error: unknown) => {
        console.error("Model preparation failed", error);
        return settle(true);
      });
  }, []);

  return { status, percent, checkFailed, check, download };
}
