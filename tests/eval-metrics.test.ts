import { describe, expect, test } from "bun:test";
import { accuracy, macroF1, mean, recallAtK, reciprocalRank } from "../evals/metrics.js";

describe("eval metrics", () => {
  test("accuracy is the fraction of exact label matches", () => {
    expect(accuracy(["cat", "cat", "dog"], ["cat", "dog", "dog"])).toBeCloseTo(2 / 3);
  });

  test("macro-F1 averages per-class F1 over gold labels", () => {
    expect(macroF1(["cat", "cat", "dog"], ["cat", "dog", "dog"])).toBeCloseTo(2 / 3);
  });

  test("recall at k and reciprocal rank use the ranked ids", () => {
    expect(recallAtK(["a", "b"], ["a", "c", "b"], 2)).toBeCloseTo(0.5);
    expect(recallAtK(["a", "b"], ["a", "c", "b"], 3)).toBe(1);
    expect(reciprocalRank(["b"], ["a", "c", "b"])).toBeCloseTo(1 / 3);
    expect(reciprocalRank(["z"], ["a", "b"])).toBe(0);
  });

  test("mean averages the values", () => {
    expect(mean([1, 0, 0.5])).toBeCloseTo(0.5);
  });

  test("rejects empty inputs and a non-positive k", () => {
    expect(() => accuracy([], [])).toThrow(/at least one/);
    expect(() => macroF1([], [])).toThrow(/at least one/);
    expect(() => recallAtK([], ["a"], 1)).toThrow(/relevant/);
    expect(() => recallAtK(["a"], ["a"], 0)).toThrow(/k/);
    expect(() => reciprocalRank([], ["a"])).toThrow(/relevant/);
    expect(() => mean([])).toThrow(/values/);
  });
});
