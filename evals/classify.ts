import { sanitizeClassification } from "../src/llm/validate.js";
import type { ClassificationResult } from "../src/types/index.js";
import { accuracy, macroF1 } from "./metrics.js";
import type { ClassificationReport, GoldClassification } from "./types.js";

export async function evaluateClassification(
  cases: readonly GoldClassification[],
  classify: (text: string) => ClassificationResult | Promise<ClassificationResult>,
): Promise<ClassificationReport> {
  if (cases.length === 0) throw new Error("classification eval requires at least one case");

  const expectedCategory: string[] = [];
  const predictedCategory: string[] = [];
  const expectedSentiment: string[] = [];
  const predictedSentiment: string[] = [];
  const misses: ClassificationReport["misses"] = [];

  for (const item of cases) {
    const result = sanitizeClassification(await classify(item.text));
    expectedCategory.push(item.category);
    predictedCategory.push(result.category);
    expectedSentiment.push(item.sentiment);
    predictedSentiment.push(result.sentiment);
    if (result.category !== item.category) {
      misses.push({
        id: item.id,
        field: "category",
        expected: item.category,
        predicted: result.category,
      });
    }
    if (result.sentiment !== item.sentiment) {
      misses.push({
        id: item.id,
        field: "sentiment",
        expected: item.sentiment,
        predicted: result.sentiment,
      });
    }
  }

  return {
    categoryAccuracy: accuracy(expectedCategory, predictedCategory),
    categoryMacroF1: macroF1(expectedCategory, predictedCategory),
    sentimentAccuracy: accuracy(expectedSentiment, predictedSentiment),
    total: cases.length,
    misses,
  };
}
