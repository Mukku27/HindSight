import type { Entry } from "../types/index.js";
import { log } from "../utils/logger.js";
import type { Embedder } from "./embeddings.js";
import type { JournalStore, ScoredEntry } from "./store.js";

const MIN_SCORE = 0.3;
const RELATED_SCORE = 0.84;

export class Retrieval {
  constructor(
    private store: JournalStore,
    private embedder: Embedder,
    private debug: boolean,
  ) {}

  async semanticSearch(sender: string, query: string, topK = 5): Promise<Entry[]> {
    const queryEmbedding = await this.embedder.embed(query);
    const scored = await this.rank(sender, queryEmbedding, topK, MIN_SCORE);
    return scored.map((item) => item.entry);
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

  async findRelated(sender: string, embedding: number[], excludeId: string): Promise<Entry | null> {
    const scored = await this.rank(sender, embedding, 4, RELATED_SCORE);
    return scored.find((item) => item.entry.id !== excludeId)?.entry ?? null;
  }

  private async rank(
    sender: string,
    embedding: number[],
    topK: number,
    minScore: number,
  ): Promise<ScoredEntry[]> {
    const scored = await this.store.searchByEmbedding(
      sender,
      embedding,
      this.embedder.model,
      topK,
      minScore,
    );
    const top = scored[0];
    log.debug(`Semantic search top score=${top ? top.score.toFixed(3) : "none"}`, this.debug);
    return scored;
  }
}
