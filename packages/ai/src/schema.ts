// The answer format handed to Chrome's on-device model. firebase/ai's Schema adds "nullable": false to every
// field when it becomes JSON, and Chrome's model answers differently with it: in a five-bill story it read
// "AB 38" (a Wisconsin bill) as U.S. Congress 6 times in 6, and as Wisconsin 6 in 6 without it (2026-11-29).
export function plainSchema(schema: unknown): unknown {
  return JSON.parse(JSON.stringify(schema), (key, value: unknown) => (key === "nullable" ? undefined : value));
}
