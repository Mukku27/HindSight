import { ReflectAgent } from "./agent.js";
import { LLMClient } from "./llm/client.js";
import { HeuristicModel } from "./llm/heuristic.js";
import type { TextModel } from "./llm/types.js";
import { EmbeddingClient, HashEmbedder, type Embedder } from "./memory/embeddings.js";
import { MemoryStore } from "./memory/memory-store.js";
import { NeonStore } from "./memory/neon-store.js";
import { Retrieval } from "./memory/retrieval.js";
import type { JournalStore } from "./memory/store.js";
import type { ReflectConfig } from "./types/index.js";

export async function createAgent(config: ReflectConfig): Promise<ReflectAgent> {
  const store = openStore(config);
  await store.init();
  const llm: TextModel = config.groqApiKey ? new LLMClient(config) : new HeuristicModel();
  const embedder: Embedder = config.geminiApiKey
    ? new EmbeddingClient(config)
    : new HashEmbedder(config.embeddingDimensions);
  const retrieval = new Retrieval(store, embedder, config.debug);
  return new ReflectAgent({ config, store, llm, embedder, retrieval });
}

function openStore(config: ReflectConfig): JournalStore {
  if (config.databaseUrl) return new NeonStore(config);
  return new MemoryStore();
}
