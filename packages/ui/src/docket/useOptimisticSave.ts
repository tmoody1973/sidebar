import { useCallback, useState } from "react";

// Save shows "Saved" at once; if the write fails it rolls back and says so.
export function useOptimisticSave(write: () => Promise<void>, alreadySaved = false) {
  const [state, setState] = useState<"idle" | "saved">(alreadySaved ? "saved" : "idle");
  const [message, setMessage] = useState<string | null>(null);

  const save = useCallback(async () => {
    setState("saved");
    setMessage(null);
    try {
      await write();
      setMessage("Saved. Only the bill number was sent.");
    } catch (error) {
      console.error("Save to docket failed", error);
      setState("idle");
      setMessage("Could not save. Try again.");
    }
  }, [write]);

  return { state, message, save };
}
