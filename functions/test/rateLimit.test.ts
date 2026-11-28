import { describe, expect, it } from "vitest";
import { createRateLimiter } from "../src/rateLimit";

describe("createRateLimiter", () => {
  it("allows up to the limit per account within the window, then refuses", () => {
    const limiter = createRateLimiter(3, 3_600_000);
    const t = 1_000_000;
    expect([1, 2, 3, 4].map(() => limiter.allow("u1", t))).toEqual([true, true, true, false]);
    expect(limiter.allow("u2", t)).toBe(true);
  });
  it("opens again when the window has passed", () => {
    const limiter = createRateLimiter(1, 1000);
    expect(limiter.allow("u1", 0)).toBe(true);
    expect(limiter.allow("u1", 500)).toBe(false);
    expect(limiter.allow("u1", 1001)).toBe(true);
  });
});
