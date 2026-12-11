import type { ReflectConfig } from "../types/index.js";
import { fetchWithRetry } from "../utils/http.js";
import { log } from "../utils/logger.js";

export interface Embedder {
  readonly model: string;
  embed(text: string): Promise<number[]>;
}

interface GeminiEmbeddingResponse {
  embedding?: {
    values?: number[];
  };
}

const MODEL_PATTERN = /^[A-Za-z0-9._-]+$/;

export function geminiEmbedRequest(args: {
  apiKey: string;
  model: string;
  text: string;
  dimensions: number;
}): { url: string; headers: Record<string, string>; body: string } {
  if (!MODEL_PATTERN.test(args.model)) {
    throw new Error(`EMBEDDING_MODEL contains unsupported characters: ${args.model}`);
  }

  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${args.model}:embedContent`,
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": args.apiKey,
    },
    body: JSON.stringify({
      model: `models/${args.model}`,
      content: { parts: [{ text: args.text }] },
      outputDimensionality: args.dimensions,
    }),
  };
}

export class EmbeddingClient implements Embedder {
  readonly model: string;
  private apiKey: string;
  private dimensions: number;
  private debug: boolean;

  constructor(config: ReflectConfig) {
    this.apiKey = config.geminiApiKey;
    this.model = config.embeddingModel;
    this.dimensions = config.embeddingDimensions;
    this.debug = config.debug;
  }

  async embed(text: string): Promise<number[]> {
    const request = geminiEmbedRequest({
      apiKey: this.apiKey,
      model: this.model,
      text,
      dimensions: this.dimensions,
    });

    log.debug(`Embedding ${text.length} chars with ${this.model}`, this.debug);

    const res = await fetchWithRetry(
      request.url,
      {
        method: "POST",
        headers: request.headers,
        body: request.body,
      },
      { timeoutMs: 20_000 },
    );

    if (!res.ok) {
      const errText = (await res.text()).slice(0, 180);
      throw new Error(`Gemini embedding error ${res.status}: ${errText}`);
    }

    const data = (await res.json()) as GeminiEmbeddingResponse;
    const values = data.embedding?.values;
    if (!values || values.length === 0) {
      throw new Error("Gemini embedding response did not include values.");
    }
    return values;
  }
}

export class HashEmbedder implements Embedder {
  readonly model: string;

  constructor(
    private readonly dimensions: number,
    model = "local-hash-v1",
  ) {
    if (!Number.isInteger(dimensions) || dimensions < 8) {
      throw new Error("Hash embedder dimensions must be an integer >= 8.");
    }
    this.model = model;
  }

  async embed(text: string): Promise<number[]> {
    return hashEmbed(text, this.dimensions);
  }
}

export function hashEmbed(text: string, dimensions: number): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 2);
  const usable = tokens.length > 0 ? tokens : ["empty"];

  for (const token of usable) {
    const hash = fnv1a(token);
    const index = hash % dimensions;
    const sign = (hash & 1) === 0 ? 1 : -1;
    vector[index] = (vector[index] ?? 0) + sign;
  }

  return normalize(vector);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const left = a[i] ?? 0;
    const right = b[i] ?? 0;
    dot += left * right;
    normA += left * left;
    normB += right * right;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function fnv1a(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function normalize(vector: number[]): number[] {
  let sum = 0;
  for (const value of vector) sum += value * value;
  const norm = Math.sqrt(sum);
  if (norm === 0) return vector;
  return vector.map((value) => value / norm);
}
