// Stopwatch entries for slow-read diagnosis. Nothing is logged or sent: read them in the panel with
// performance.getEntriesByType("measure").
// ponytail: entries accumulate for the panel's lifetime (about ten per read); clear them if a panel ever lives for days.

export async function timed<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    performance.measure(name, { start, end: performance.now() });
  }
}
