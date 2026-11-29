import { describe, expect, test } from "bun:test";
import { toVectorLiteral, vectorLiteralFromStored } from "../src/memory/vector.js";

describe("pgvector literals", () => {
  test("formats 768 finite dimensions and rejects anything else", () => {
    const values = Array.from({ length: 768 }, (_, index) => (index === 0 ? 0.25 : 0));
    expect(toVectorLiteral(values)).toBe(`[${values.join(",")}]`);
    expect(() => toVectorLiteral([1, 2, 3])).toThrow(/768/);
    expect(() => toVectorLiteral(Array.from({ length: 768 }, () => Number.NaN))).toThrow(
      /non-finite/,
    );
  });

  test("reads a legacy JSON embedding and ignores a short one", () => {
    const values = Array.from({ length: 768 }, () => 0.1);
    const stored = vectorLiteralFromStored(JSON.stringify(values));
    expect(stored?.model).toBe("gemini-embedding-001");
    expect(stored?.literal.startsWith("[0.1,")).toBe(true);
    expect(vectorLiteralFromStored("[1,2,3]")).toBeNull();
    expect(vectorLiteralFromStored("not-json")).toBeNull();
  });
});
