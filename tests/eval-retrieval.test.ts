import { describe, expect, test } from "bun:test";
import { parseRetrievalFixture } from "../evals/fixture.js";
import rawRetrieval from "../evals/fixtures/retrieval.json";
import { evaluateRetrieval } from "../evals/retrieve.js";

describe("retrieval eval", () => {
  test("keeps paraphrase queries out of the lexical mean", async () => {
    const fixture = parseRetrievalFixture({
      entries: [
        {
          id: "auth",
          text: "Finally shipped the auth flow after debugging.",
          category: "win",
          sentiment: "positive",
          tags: ["auth"],
        },
        {
          id: "sleep",
          text: "Stayed up until 3am debugging a race condition.",
          category: "frustration",
          sentiment: "negative",
          tags: ["sleep"],
        },
      ],
      queries: [
        { id: "q-auth", query: "auth flow", relevant: ["auth"], track: "lexical" },
        { id: "q-burnout", query: "burnout", relevant: ["sleep"], track: "paraphrase" },
      ],
    });

    const report = await evaluateRetrieval(fixture, { dimensions: 64 });
    expect(report.lexicalRecallAt5).toBe(1);
    expect(report.paraphraseRecallAt5).toBe(0);
  });

  test("rejects a relevant id that is not in the corpus", () => {
    expect(() =>
      parseRetrievalFixture({
        entries: [
          {
            id: "auth",
            text: "auth flow",
            category: "win",
            sentiment: "positive",
            tags: [],
          },
        ],
        queries: [{ id: "q", query: "auth", relevant: ["missing"], track: "lexical" }],
      }),
    ).toThrow(/unknown entry/);
  });

  test("finds the long onboarding note by keyword and the split flaky query by embedding", async () => {
    const report = await evaluateRetrieval(parseRetrievalFixture(rawRetrieval));
    const onboarding = report.queries.find((query) => query.id === "q-onboarding");
    const flaky = report.queries.find((query) => query.id === "q-flaky");

    expect(onboarding?.semanticRecallAt5).toBe(0);
    expect(onboarding?.recallAt5).toBe(1);
    expect(flaky?.recallAt5).toBe(1);
    expect(flaky?.semanticRecallAt5).toBe(1);
  });
});
