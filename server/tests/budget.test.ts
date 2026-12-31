import { afterEach, describe, expect, it } from "vitest";

import { settings } from "#/config.ts";
import { compute, describe as describeBudget } from "#/core/budget.ts";

const savedModelContextWindow = settings.modelContextWindow;

afterEach(() => {
  settings.modelContextWindow = savedModelContextWindow;
});

describe("budget", () => {
  it("treats a large window as healthy", () => {
    const b = compute(1_000_000);
    expect(b.healthy).toBe(true);
    expect(b.sliding).toBeGreaterThan(0);
    expect(b.turns).toBeGreaterThanOrEqual(1);
  });

  it("flags a window that cannot fit one turn", () => {
    const b = compute(1_000);
    expect(b.healthy).toBe(false);
    expect(b.sliding).toBe(0);
    expect(describeBudget(b)).toContain("healthy=no");
  });

  it.each([
    [0, 65_536],
    [32_768, 32_768],
    [128_000, 128_000],
  ])(
    "uses window %i from config with resolved capacity %i",
    (configured, expected) => {
      settings.modelContextWindow = configured;
      expect(compute().window).toBe(expected);
    },
  );
});
