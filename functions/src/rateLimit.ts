// Fixed-window limit on fresh (uncached) lookups per account, so one script cannot exhaust the data-API keys.
// ponytail: in memory per function instance; with maxInstances capped this bounds the total. Firestore counter if abuse is distributed.

export function createRateLimiter(limit: number, windowMs: number) {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    allow(uid: string, now: number): boolean {
      const w = windows.get(uid);
      if (!w || now - w.start >= windowMs) {
        windows.set(uid, { start: now, count: 1 });
        return true;
      }
      if (w.count >= limit) return false;
      windows.set(uid, { start: w.start, count: w.count + 1 });
      return true;
    },
  };
}
