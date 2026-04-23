import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { randomUUID } from "crypto";
import type { Entry, EntryRow, EntryCategory, Sentiment, ReflectConfig } from "../types/index.js";
import { log } from "../utils/logger.js";

type Sql = NeonQueryFunction<false, false>;

export class Store {
  private sql: Sql;
  private debug: boolean;
  private initialized = false;

  constructor(config: ReflectConfig) {
    this.debug = config.debug;
    this.sql = neon(config.databaseUrl);
    log.debug("Neon client created", this.debug);
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await this.migrate();
    this.initialized = true;
  }

  private async migrate(): Promise<void> {
    await this.sql`
      CREATE TABLE IF NOT EXISTS entries (
        id TEXT PRIMARY KEY,
        text TEXT NOT NULL,
        timestamp BIGINT NOT NULL,
        date_str TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        sentiment TEXT NOT NULL DEFAULT 'neutral',
        tags TEXT NOT NULL DEFAULT '[]',
        embedding TEXT
      )
    `;

    await this.sql`
      CREATE INDEX IF NOT EXISTS idx_entries_timestamp ON entries(timestamp DESC)
    `;

    await this.sql`
      CREATE INDEX IF NOT EXISTS idx_entries_category ON entries(category)
    `;

    log.debug("Database migrated", this.debug);
  }

  // ─── Write ──────────────────────────────────────────────

  async insert(entry: Omit<Entry, "id">): Promise<Entry> {
    const id = randomUUID().slice(0, 8);
    const tagsJson = JSON.stringify(entry.tags);
    const embeddingJson = entry.embedding ? JSON.stringify(entry.embedding) : null;

    await this.sql`
      INSERT INTO entries (id, text, timestamp, date_str, category, sentiment, tags, embedding)
      VALUES (
        ${id},
        ${entry.text},
        ${entry.timestamp},
        ${entry.date_str},
        ${entry.category},
        ${entry.sentiment},
        ${tagsJson},
        ${embeddingJson}
      )
    `;

    log.debug(`Inserted entry ${id}: "${entry.text.slice(0, 40)}..."`, this.debug);
    return { ...entry, id };
  }

  // ─── Read ───────────────────────────────────────────────

  async getRecent(limit: number = 20): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT * FROM entries ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getSince(since: number, limit: number = 100): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT * FROM entries WHERE timestamp >= ${since}
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getByCategory(category: EntryCategory, limit: number = 20): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT * FROM entries WHERE category = ${category}
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async searchText(query: string, limit: number = 10): Promise<Entry[]> {
    const pattern = `%${query}%`;
    const rows = (await this.sql`
      SELECT * FROM entries WHERE text ILIKE ${pattern}
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getAllWithEmbeddings(): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT * FROM entries WHERE embedding IS NOT NULL ORDER BY timestamp DESC
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getAllTimestamps(): Promise<number[]> {
    const rows = (await this.sql`
      SELECT timestamp FROM entries ORDER BY timestamp ASC
    `) as { timestamp: number | string }[];
    return rows.map((r) => Number(r.timestamp));
  }

  async count(): Promise<number> {
    const rows = (await this.sql`
      SELECT COUNT(*)::int AS count FROM entries
    `) as { count: number }[];
    return rows[0]?.count ?? 0;
  }

  async getTagCounts(): Promise<Map<string, number>> {
    const entries = await this.getRecent(200);
    const tagMap = new Map<string, number>();
    for (const entry of entries) {
      for (const tag of entry.tags) {
        tagMap.set(tag, (tagMap.get(tag) ?? 0) + 1);
      }
    }
    return tagMap;
  }

  async close(): Promise<void> {
    log.debug("Neon client released (no-op)", this.debug);
  }
}

function rowToEntry(row: EntryRow): Entry {
  return {
    id: row.id,
    text: row.text,
    timestamp: typeof row.timestamp === "string" ? Number(row.timestamp) : row.timestamp,
    date_str: row.date_str,
    category: row.category as EntryCategory,
    sentiment: row.sentiment as Sentiment,
    tags: JSON.parse(row.tags),
    embedding: row.embedding ? JSON.parse(row.embedding) : undefined,
  };
}
