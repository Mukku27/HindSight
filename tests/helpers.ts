import type { ReflectConfig } from "../src/types/index.js";
import { ReflectAgent } from "../src/agent.js";
import { HeuristicModel } from "../src/llm/heuristic.js";
import { HashEmbedder, type Embedder } from "../src/memory/embeddings.js";
import { MemoryStore } from "../src/memory/memory-store.js";
import { Retrieval } from "../src/memory/retrieval.js";

export function testConfig(overrides: Partial<ReflectConfig> = {}): ReflectConfig {
  return {
    groqApiKey: "",
    geminiApiKey: "",
    groqModel: "local",
    embeddingModel: "local-hash-v1",
    databaseUrl: "",
    debug: false,
    pollInterval: 2000,
    embeddingDimensions: 64,
    nudgeEnabled: false,
    nudgeThresholdHours: 24,
    nudgeCheckIntervalMs: 3_600_000,
    ...overrides,
  };
}

export async function testAgent(
  overrides: Partial<ReflectConfig> = {},
  embedder: Embedder = new HashEmbedder(testConfig(overrides).embeddingDimensions),
): Promise<ReflectAgent> {
  const config = testConfig(overrides);
  const store = new MemoryStore();
  await store.init();
  return new ReflectAgent({
    config,
    store,
    llm: new HeuristicModel(),
    embedder,
    retrieval: new Retrieval(store, embedder, false),
  });
}
