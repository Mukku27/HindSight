import type { Entry } from "../types/index.js";
import { EmbeddingClient, cosineSimilarity } from "./embeddings.js";
import { Store } from "./store.js";
import { log } from "../utils/logger.js";

export class Retrieval {
  private store: Store;
  private embedder: EmbeddingClient;
  private debug: boolean;

  constructor(store: Store, embedder: EmbeddingClient, debug: boolean) {
    this.store = store;
    this.embedder = embedder;
    this.debug = debug;
  }

  async semanticSearch(query: string, topK: number = 5): Promise<Entry[]> {
    const queryEmbedding = await this.embedder.embed(query);
    const entries = await this.store.getAllWithEmbeddings();

    if (entries.length === 0) return [];

    const scored = entries
      .map((entry) => ({
        entry,
        score: cosineSimilarity(queryEmbedding, entry.embedding!),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    log.debug(
      `Semantic search "${query}": top score=${scored[0]?.score.toFixed(3)}`,
      this.debug
    );

    // filter out very low similarity
    return scored
      .filter((s) => s.score > 0.3)
      .map((s) => s.entry);
  }

  async hybridSearch(query: string, topK: number = 5): Promise<Entry[]> {
    // combine text search + semantic search, deduplicate
    const [textResults, semanticResults] = await Promise.all([
      this.store.searchText(query, topK),
      this.semanticSearch(query, topK),
    ]);

    const seen = new Set<string>();
    const combined: Entry[] = [];

    // semantic results first (higher quality)
    for (const entry of [...semanticResults, ...textResults]) {
      if (!seen.has(entry.id)) {
        seen.add(entry.id);
        combined.push(entry);
      }
    }

    return combined.slice(0, topK);
  }
}
