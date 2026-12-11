import type { ClassificationReport, RetrievalReport } from "./types.js";

/** Regression lock. Each value is the measured local score, floored to 3 decimals. */
export const FLOORS = {
  categoryAccuracy: 0.7,
  categoryMacroF1: 0.738,
  sentimentAccuracy: 0.7,
  lexicalRecallAt5: 1,
  lexicalMrr: 1,
} as const;

export function meetsFloors(
  classification: ClassificationReport,
  retrieval: RetrievalReport,
): boolean {
  return (
    classification.categoryAccuracy >= FLOORS.categoryAccuracy &&
    classification.categoryMacroF1 >= FLOORS.categoryMacroF1 &&
    classification.sentimentAccuracy >= FLOORS.sentimentAccuracy &&
    retrieval.lexicalRecallAt5 >= FLOORS.lexicalRecallAt5 &&
    retrieval.lexicalMrr >= FLOORS.lexicalMrr
  );
}
