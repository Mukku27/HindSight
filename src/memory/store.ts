import { randomUUID } from "node:crypto";
import type { Entry, EntryCategory, EntryRow, Sentiment } from "../types/index.js";

export interface ScoredEntry {
  entry: Entry;
  score: number;
}

export interface SenderActivity {
  lastSeen: number;
  lastNudged: number | null;
}

export interface JournalStore {
  init(): Promise<void>;
  insert(entry: Omit<Entry, "id">): Promise<Entry>;
  getRecent(sender: string, limit?: number): Promise<Entry[]>;
  getSince(sender: string, since: number, limit?: number): Promise<Entry[]>;
  getByCategory(sender: string, category: EntryCategory, limit?: number): Promise<Entry[]>;
  searchText(sender: string, query: string, limit?: number): Promise<Entry[]>;
  searchByEmbedding(
    sender: string,
    embedding: number[],
    model: string,
    topK: number,
    minScore: number,
  ): Promise<ScoredEntry[]>;
  getAllWithEmbeddings(sender: string): Promise<Entry[]>;
  getAllTimestamps(sender: string): Promise<number[]>;
  count(sender?: string): Promise<number>;
  getTagCounts(sender: string): Promise<Map<string, number>>;
  getActivity(sender: string): Promise<SenderActivity | null>;
  saveActivity(sender: string, activity: SenderActivity): Promise<void>;
  close(): Promise<void>;
}

export function newEntryId(): string {
  return randomUUID();
}

export function rowToEntry(row: EntryRow): Entry {
  return {
    id: row.id,
    sender: row.sender || "local",
    text: row.text,
    timestamp: typeof row.timestamp === "string" ? Number(row.timestamp) : row.timestamp,
    date_str: row.date_str,
    category: row.category as EntryCategory,
    sentiment: row.sentiment as Sentiment,
    tags: parseTags(row.tags),
    embedding: parseEmbedding(row.embedding),
    embeddingModel: row.embedding_model || undefined,
  };
}

function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((tag): tag is string => typeof tag === "string");
  } catch {
    return [];
  }
}

function parseEmbedding(raw: string | null): number[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return undefined;
    const values = parsed.map((value) => Number(value));
    if (values.some((value) => !Number.isFinite(value))) return undefined;
    return values;
  } catch {
    return undefined;
  }
}
