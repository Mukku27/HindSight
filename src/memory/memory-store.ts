import type { Entry, EntryCategory } from "../types/index.js";
import { cosineSimilarity } from "./embeddings.js";
import { type JournalStore, newEntryId, type ScoredEntry, type SenderActivity } from "./store.js";

type StoredEntry = Entry & { seq: number };

export class MemoryStore implements JournalStore {
  private entries: StoredEntry[] = [];
  private activity = new Map<string, SenderActivity>();
  private nextSeq = 1;
  private initialized = false;

  async init(): Promise<void> {
    this.initialized = true;
  }

  async insert(entry: Omit<Entry, "id">): Promise<Entry> {
    this.assertReady();
    const saved: StoredEntry = {
      ...entry,
      id: newEntryId(),
      tags: [...entry.tags],
      seq: this.nextSeq++,
    };
    this.entries.push(saved);
    return this.clone(saved);
  }

  async getRecent(sender: string, limit = 20): Promise<Entry[]> {
    return this.newestFirst(sender)
      .slice(0, limit)
      .map((entry) => this.clone(entry));
  }

  async getSince(sender: string, since: number, limit = 100): Promise<Entry[]> {
    return this.newestFirst(sender)
      .filter((entry) => entry.timestamp >= since)
      .slice(0, limit)
      .map((entry) => this.clone(entry));
  }

  async getByCategory(sender: string, category: EntryCategory, limit = 20): Promise<Entry[]> {
    return this.newestFirst(sender)
      .filter((entry) => entry.category === category)
      .slice(0, limit)
      .map((entry) => this.clone(entry));
  }

  async searchText(sender: string, query: string, limit = 10): Promise<Entry[]> {
    const needle = query.toLowerCase();
    return this.newestFirst(sender)
      .filter((entry) => entry.text.toLowerCase().includes(needle))
      .slice(0, limit)
      .map((entry) => this.clone(entry));
  }

  async searchByEmbedding(
    sender: string,
    embedding: number[],
    model: string,
    topK: number,
    minScore: number,
  ): Promise<ScoredEntry[]> {
    return this.newestFirst(sender)
      .filter((entry) => entry.embedding && entry.embedding.length === embedding.length)
      .filter((entry) => !entry.embeddingModel || entry.embeddingModel === model)
      .map((entry) => ({
        entry: this.clone(entry),
        score: cosineSimilarity(embedding, entry.embedding ?? []),
      }))
      .filter((item) => item.score > minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  async getAllWithEmbeddings(sender: string): Promise<Entry[]> {
    return this.newestFirst(sender)
      .filter((entry) => entry.embedding && entry.embedding.length > 0)
      .map((entry) => this.clone(entry));
  }

  async getAllTimestamps(sender: string): Promise<number[]> {
    return this.matching(sender)
      .sort((a, b) => a.timestamp - b.timestamp || a.seq - b.seq)
      .map((entry) => entry.timestamp);
  }

  async count(sender?: string): Promise<number> {
    if (!sender) return this.entries.length;
    return this.matching(sender).length;
  }

  async getTagCounts(sender: string): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    const recent = this.newestFirst(sender).slice(0, 200);
    for (const entry of recent) {
      for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return counts;
  }

  async getActivity(sender: string): Promise<SenderActivity | null> {
    this.assertReady();
    const saved = this.activity.get(sender);
    return saved ? { ...saved } : null;
  }

  async saveActivity(sender: string, activity: SenderActivity): Promise<void> {
    this.assertReady();
    this.activity.set(sender, { ...activity });
  }

  async close(): Promise<void> {
    this.initialized = false;
  }

  private matching(sender: string): StoredEntry[] {
    this.assertReady();
    return this.entries.filter((entry) => entry.sender === sender);
  }

  private newestFirst(sender: string): StoredEntry[] {
    return this.matching(sender).sort((a, b) => b.timestamp - a.timestamp || b.seq - a.seq);
  }

  private assertReady(): void {
    if (!this.initialized) throw new Error("Memory store is not initialized.");
  }

  private clone(entry: StoredEntry): Entry {
    return {
      id: entry.id,
      sender: entry.sender,
      text: entry.text,
      timestamp: entry.timestamp,
      date_str: entry.date_str,
      category: entry.category,
      sentiment: entry.sentiment,
      tags: [...entry.tags],
      embedding: entry.embedding ? [...entry.embedding] : undefined,
      embeddingModel: entry.embeddingModel,
    };
  }
}
