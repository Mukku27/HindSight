import type { ReflectConfig } from "../types/index.js";
import { log } from "../utils/logger.js";

interface GeminiEmbeddingResponse {
  embedding: {
    values: number[];
  };
}

export class EmbeddingClient {
  private apiKey: string;
  private model: string;
  private dimensions: number;
  private debug: boolean;

  constructor(config: ReflectConfig) {
    this.apiKey = config.geminiApiKey;
    this.model = config.embeddingModel;
    this.dimensions = config.embeddingDimensions;
    this.debug = config.debug;
  }

  async embed(text: string): Promise<number[]> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:embedContent?key=${this.apiKey}`;

    const body = {
      model: `models/${this.model}`,
      content: {
        parts: [{ text }],
      },
      outputDimensionality: this.dimensions,
    };

    log.debug(`Embedding: "${text.slice(0, 50)}..."`, this.debug);

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini Embedding API error ${res.status}: ${errText}`);
    }

    const data = (await res.json()) as GeminiEmbeddingResponse;
    return data.embedding.values;
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    // Gemini doesn't have a native batch endpoint for embeddings in the free tier
    // so we process sequentially with a small delay to respect rate limits
    const results: number[][] = [];
    for (const text of texts) {
      results.push(await this.embed(text));
      await new Promise((r) => setTimeout(r, 100));
    }
    return results;
  }
}

// ─── Cosine Similarity ────────────────────────────────────

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
