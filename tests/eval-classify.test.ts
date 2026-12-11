import { describe, expect, test } from "bun:test";
import { evaluateClassification } from "../evals/classify.js";
import { parseClassificationCases } from "../evals/fixture.js";
import rawCases from "../evals/fixtures/classification.json";

describe("classification eval", () => {
  test("scores a perfect prediction as accuracy 1", async () => {
    const cases = parseClassificationCases([
      { id: "only", text: "Shipped the fix", category: "win", sentiment: "positive" },
    ]);
    const report = await evaluateClassification(cases, async () => ({
      category: "win",
      sentiment: "positive",
      tags: ["shipped"],
    }));

    expect(report.total).toBe(1);
    expect(report.categoryAccuracy).toBe(1);
    expect(report.categoryMacroF1).toBe(1);
    expect(report.sentimentAccuracy).toBe(1);
    expect(report.misses).toHaveLength(0);
  });

  test("records category and sentiment misses separately", async () => {
    const cases = parseClassificationCases([
      { id: "row", text: "Shipped the fix", category: "win", sentiment: "positive" },
    ]);
    const report = await evaluateClassification(cases, () => ({
      category: "general",
      sentiment: "neutral",
      tags: [],
    }));

    expect(report.misses.map((miss) => miss.field)).toEqual(["category", "sentiment"]);
    expect(report.misses[0]).toMatchObject({ id: "row", expected: "win", predicted: "general" });
  });

  test("rejects a category outside the journal schema", () => {
    expect(() =>
      parseClassificationCases([
        { id: "bad", text: "hello", category: "meltdown", sentiment: "positive" },
      ]),
    ).toThrow(/category/);
  });

  test("rejects a duplicate id", () => {
    expect(() =>
      parseClassificationCases([
        { id: "same", text: "one", category: "general", sentiment: "neutral" },
        { id: "same", text: "two", category: "general", sentiment: "neutral" },
      ]),
    ).toThrow(/duplicate/);
  });

  test("keeps every category and the paraphrase rows in the checked-in set", () => {
    const cases = parseClassificationCases(rawCases);
    const categories = new Set(cases.map((item) => item.category));

    expect(cases).toHaveLength(30);
    expect(categories.size).toBe(10);
    expect(cases.map((item) => item.id)).toContain("closed-auth");
    expect(cases.map((item) => item.id)).toContain("late-nights");
  });
});
