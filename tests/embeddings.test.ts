import { describe, expect, test } from "bun:test";
import { cosineSimilarity, geminiEmbedRequest, hashEmbed } from "../src/memory/embeddings.js";

describe("embeddings", () => {
  test("cosine similarity is 1 for the same vector", () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([1], [1, 2])).toBe(0);
  });

  test("hash embeddings are stable and match shared words", () => {
    const left = hashEmbed("shipped the auth flow", 64);
    const right = hashEmbed("shipped the auth flow", 64);
    const other = hashEmbed("quiet morning walk", 64);
    expect(left).toEqual(right);
    expect(cosineSimilarity(left, right)).toBeGreaterThan(0.99);
    expect(cosineSimilarity(left, other)).toBeLessThan(cosineSimilarity(left, right));
  });

  test("keeps the Gemini API key out of the URL", () => {
    const request = geminiEmbedRequest({
      apiKey: "test-key-value",
      model: "gemini-embedding-001",
      text: "hello",
      dimensions: 768,
    });
    expect(request.url).not.toContain("test-key-value");
    expect(request.headers["x-goog-api-key"]).toBe("test-key-value");
  });

  test("rejects an embedding model that could change the request path", () => {
    expect(() =>
      geminiEmbedRequest({
        apiKey: "test-key-value",
        model: "../other",
        text: "hello",
        dimensions: 768,
      }),
    ).toThrow();
  });
});
