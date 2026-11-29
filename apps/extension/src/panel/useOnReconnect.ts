import { useEffect, useRef } from "react";

// Calls `run` each time the browser comes back online, only while `active`. The listener is gone when inactive or unmounted.
// If the network is already back when the hook turns on (it returned while the offline read was still running), `run` runs once now.
export function useOnReconnect(active: boolean, run: () => void) {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (!active) return;
    if (navigator.onLine) latest.current();
    const handler = () => latest.current();
    window.addEventListener("online", handler);
    return () => window.removeEventListener("online", handler);
  }, [active]);
}
