import { describe, expect, it } from "vitest";
import { checkRateLimit } from "@/lib/rate-limit";

describe("checkRateLimit", () => {
  it("permits requests under limit and blocks once exceeded", () => {
    const key = `test-rate-${Date.now()}`;
    const r1 = checkRateLimit(key, 2, 10_000);
    const r2 = checkRateLimit(key, 2, 10_000);
    const r3 = checkRateLimit(key, 2, 10_000);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });
});
