import { describe, expect, test } from "bun:test";
import { classifyText } from "../src/llm/heuristic.js";
import { sanitizeClassification } from "../src/llm/validate.js";

describe("classification", () => {
  test("maps obvious entries with the local model", () => {
    expect(classifyText("Finally shipped the auth flow").category).toBe("win");
    expect(classifyText("Frustrated that CI keeps failing").category).toBe("frustration");
    expect(classifyText("Grateful for the review today").category).toBe("gratitude");
  });

  test("drops categories and tags the model is not allowed to invent", () => {
    const result = sanitizeClassification({
      category: "meltdown",
      sentiment: "furious",
      tags: ["CI Pipeline", "ok", "", 12, "ship"],
    });
    expect(result.category).toBe("general");
    expect(result.sentiment).toBe("neutral");
    expect(result.tags).toEqual(["ci-pipeline", "ok", "ship"]);
  });
});
