import { useEffect, useRef } from "react";

// Calls `run` each time the browser comes back online, only while `active`. The listener is gone when inactive or unmounted.
export function useOnReconnect(active: boolean, run: () => void) {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (!active) return;
    const handler = () => latest.current();
    window.addEventListener("online", handler);
    return () => window.removeEventListener("online", handler);
  }, [active]);
}
