import { FLOORS } from "./floors.js";
import type { ClassificationReport, RetrievalReport } from "./types.js";

export function formatReport(
  classification: ClassificationReport,
  retrieval: RetrievalReport,
  passed: boolean,
): string {
  const lines = [
    "Classification (local heuristic)",
    `  cases               ${classification.total}`,
    `  category accuracy   ${fmt(classification.categoryAccuracy)}  floor ${fmt(FLOORS.categoryAccuracy)}`,
    `  category macro-F1   ${fmt(classification.categoryMacroF1)}  floor ${fmt(FLOORS.categoryMacroF1)}`,
    `  sentiment accuracy  ${fmt(classification.sentimentAccuracy)}  floor ${fmt(FLOORS.sentimentAccuracy)}`,
  ];

  if (classification.misses.length > 0) {
    lines.push("  misses:");
    for (const miss of classification.misses) {
      lines.push(
        `    ${miss.id}  ${miss.field}  expected ${miss.expected}  predicted ${miss.predicted}`,
      );
    }
  }

  lines.push(
    "",
    "Retrieval (hash embedder, hybrid)",
    `  lexical recall@3    ${fmt(retrieval.lexicalRecallAt3)}`,
    `  lexical recall@5    ${fmt(retrieval.lexicalRecallAt5)}  floor ${fmt(FLOORS.lexicalRecallAt5)}`,
    `  lexical MRR         ${fmt(retrieval.lexicalMrr)}  floor ${fmt(FLOORS.lexicalMrr)}`,
    `  paraphrase recall@5 ${fmt(retrieval.paraphraseRecallAt5)}  reported only`,
  );
  for (const query of retrieval.queries) {
    const track = query.track === "paraphrase" ? "  paraphrase" : "";
    lines.push(
      `    ${query.id}  hybrid ${fmt(query.recallAt5)}  semantic ${fmt(query.semanticRecallAt5)}${track}`,
    );
  }
  lines.push("", passed ? "Floors held." : "Floors missed.");
  return lines.join("\n");
}

function fmt(value: number): string {
  return value.toFixed(3);
}
