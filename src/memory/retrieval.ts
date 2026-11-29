import type { Entry } from "../types/index.js";
import { log } from "../utils/logger.js";
import { cosineSimilarity, type Embedder } from "./embeddings.js";
import type { JournalStore } from "./store.js";

const MIN_SCORE = 0.3;

export class Retrieval {
  constructor(
    private store: JournalStore,
    private embedder: Embedder,
    private debug: boolean,
  ) {}

  async semanticSearch(sender: string, query: string, topK = 5): Promise<Entry[]> {
    const queryEmbedding = await this.embedder.embed(query);
    const entries = await this.store.getAllWithEmbeddings(sender);
    if (entries.length === 0) return [];

    const scored = entries
      .map((entry) => ({
        entry,
        score: entry.embedding ? cosineSimilarity(queryEmbedding, entry.embedding) : 0,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    const top = scored[0];
    log.debug(
      `Semantic search top score=${top ? top.score.toFixed(3) : "none"}`,
      this.debug,
    );

    return scored.filter((item) => item.score > MIN_SCORE).map((item) => item.entry);
  }

  async hybridSearch(sender: string, query: string, topK = 5): Promise<Entry[]> {
    const [textResults, semanticResults] = await Promise.all([
      this.store.searchText(sender, query, topK),
      this.semanticSearch(sender, query, topK),
    ]);

    const seen = new Set<string>();
    const combined: Entry[] = [];
    for (const entry of [...semanticResults, ...textResults]) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      combined.push(entry);
    }
    return combined.slice(0, topK);
  }
}
