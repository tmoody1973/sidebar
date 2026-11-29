import { vi } from "vitest";

// Stand-ins for the Firebase AI SDK and Chrome's LanguageModel. Test-only.
export const generateContent = vi.fn();
export const initializeDeviceModel = vi.fn();
export const getGenerativeModel = vi.fn(() => ({ generateContent, initializeDeviceModel }));

export const firebaseAiMock = {
  getAI: vi.fn(() => ({})),
  getGenerativeModel,
  GoogleAIBackend: class {},
  InferenceMode: {
    PREFER_ON_DEVICE: "prefer_on_device",
    ONLY_ON_DEVICE: "only_on_device",
    ONLY_IN_CLOUD: "only_in_cloud",
    PREFER_IN_CLOUD: "prefer_in_cloud",
  },
  // Like the real Schema, every node carries "nullable": false (see schema.test.ts).
  Schema: new Proxy({}, { get: () => (arg: unknown) => ({ schema: arg, nullable: false }) }),
};

export function setLanguageModel(availability: string | undefined) {
  const g = globalThis as Record<string, unknown>;
  if (availability === undefined) delete g.LanguageModel;
  else g.LanguageModel = { availability: vi.fn(async () => availability) };
}

export function respond(text: string, inferenceSource = "on_device") {
  generateContent.mockResolvedValueOnce({ response: { text: () => text, inferenceSource } });
}
