import { describe, expect, test } from "bun:test";
import { evaluateClassification } from "../evals/classify.js";
import { parseClassificationCases, parseRetrievalFixture } from "../evals/fixture.js";
import classificationRaw from "../evals/fixtures/classification.json";
import retrievalRaw from "../evals/fixtures/retrieval.json";
import { FLOORS, meetsFloors } from "../evals/floors.js";
import { formatReport } from "../evals/report.js";
import { evaluateRetrieval } from "../evals/retrieve.js";
import { classifyText } from "../src/llm/heuristic.js";

describe("eval floors", () => {
  test("the local baseline holds the locked floors", async () => {
    const classification = await evaluateClassification(
      parseClassificationCases(classificationRaw),
      classifyText,
    );
    const retrieval = await evaluateRetrieval(parseRetrievalFixture(retrievalRaw));
    const report = formatReport(classification, retrieval, true);

    expect(meetsFloors(classification, retrieval)).toBe(true);
    expect(classification.categoryAccuracy).toBeGreaterThanOrEqual(FLOORS.categoryAccuracy);
    expect(report).toContain("closed-auth");
    expect(report).toContain("q-onboarding");
    expect(report).toContain("paraphrase");
  });

  test("a drop in category accuracy misses the floor", async () => {
    const classification = await evaluateClassification(
      parseClassificationCases(classificationRaw),
      classifyText,
    );
    const retrieval = await evaluateRetrieval(parseRetrievalFixture(retrievalRaw));

    expect(
      meetsFloors(
        { ...classification, categoryAccuracy: FLOORS.categoryAccuracy - 0.01 },
        retrieval,
      ),
    ).toBe(false);
  });
});
