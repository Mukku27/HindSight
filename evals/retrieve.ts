import { HashEmbedder } from "../src/memory/embeddings.js";
import { MemoryStore } from "../src/memory/memory-store.js";
import { Retrieval } from "../src/memory/retrieval.js";
import { mean, recallAtK, reciprocalRank } from "./metrics.js";
import type { RetrievalFixture, RetrievalReport } from "./types.js";

const EVAL_MODEL = "eval-hash-v1";
const TOP_K = 5;

export async function evaluateRetrieval(
  fixture: RetrievalFixture,
  options: { dimensions?: number } = {},
): Promise<RetrievalReport> {
  if (fixture.queries.length === 0) throw new Error("retrieval eval requires queries");
  const lexical = fixture.queries.filter((query) => query.track === "lexical");
  if (lexical.length === 0) throw new Error("retrieval eval requires a lexical query");

  const embedder = new HashEmbedder(options.dimensions ?? 768, EVAL_MODEL);
  const store = new MemoryStore();
  await store.init();
  const fixtureIdByStoredId = new Map<string, string>();
  const base = Date.UTC(2026, 0, 1);

  for (const [index, entry] of fixture.entries.entries()) {
    const embedding = await embedder.embed(entry.text);
    const saved = await store.insert({
      sender: "eval",
      text: entry.text,
      timestamp: base + index * 60_000,
      date_str: "Thu Jan 1",
      category: entry.category,
      sentiment: entry.sentiment,
      tags: entry.tags,
      embedding,
      embeddingModel: embedder.model,
    });
    fixtureIdByStoredId.set(saved.id, entry.id);
  }

  const retrieval = new Retrieval(store, embedder, false);
  const queries = [];
  for (const query of fixture.queries) {
    const [hybrid, semantic] = await Promise.all([
      retrieval.hybridSearch("eval", query.query, TOP_K),
      retrieval.semanticSearch("eval", query.query, TOP_K),
    ]);
    const hybridIds = hybrid.map((entry) => fixtureIdByStoredId.get(entry.id) ?? entry.id);
    const semanticIds = semantic.map((entry) => fixtureIdByStoredId.get(entry.id) ?? entry.id);
    queries.push({
      id: query.id,
      query: query.query,
      track: query.track,
      recallAt3: recallAtK(query.relevant, hybridIds, 3),
      recallAt5: recallAtK(query.relevant, hybridIds, TOP_K),
      reciprocalRank: reciprocalRank(query.relevant, hybridIds),
      semanticRecallAt5: recallAtK(query.relevant, semanticIds, TOP_K),
      hybridIds,
      semanticIds,
    });
  }
  await store.close();

  const lexicalScores = queries.filter((query) => query.track === "lexical");
  const paraphraseScores = queries.filter((query) => query.track === "paraphrase");
  return {
    lexicalRecallAt3: mean(lexicalScores.map((query) => query.recallAt3)),
    lexicalRecallAt5: mean(lexicalScores.map((query) => query.recallAt5)),
    lexicalMrr: mean(lexicalScores.map((query) => query.reciprocalRank)),
    paraphraseRecallAt5:
      paraphraseScores.length === 0 ? 0 : mean(paraphraseScores.map((query) => query.recallAt5)),
    queries,
  };
}
