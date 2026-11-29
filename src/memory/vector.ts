export const VECTOR_DIMENSIONS = 768;

const LEGACY_EMBEDDING_MODEL = "gemini-embedding-001";

export function toVectorLiteral(values: number[]): string {
  if (values.length !== VECTOR_DIMENSIONS) {
    throw new Error(
      `Expected ${VECTOR_DIMENSIONS} embedding dimensions, received ${values.length}. Set EMBEDDING_DIMS=${VECTOR_DIMENSIONS}.`,
    );
  }

  const parts = values.map((value) => {
    if (!Number.isFinite(value)) throw new Error("Embedding contains a non-finite number.");
    return String(value);
  });
  return `[${parts.join(",")}]`;
}

/** Parse a JSON embedding stored by the previous text column. Returns null when it cannot be a vector. */
export function vectorLiteralFromStored(
  raw: string | null,
): { literal: string; model: string } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return {
      literal: toVectorLiteral(parsed.map((value) => Number(value))),
      model: LEGACY_EMBEDDING_MODEL,
    };
  } catch {
    return null;
  }
}
