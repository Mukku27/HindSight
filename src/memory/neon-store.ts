import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { Entry, EntryCategory, EntryRow, ReflectConfig } from "../types/index.js";
import { escapeLike } from "../utils/text.js";
import { log } from "../utils/logger.js";
import { newEntryId, rowToEntry, type JournalStore } from "./store.js";

type Sql = NeonQueryFunction<false, false>;

export class NeonStore implements JournalStore {
  private sql: Sql;
  private debug: boolean;
  private initialized = false;

  constructor(config: ReflectConfig) {
    this.debug = config.debug;
    this.sql = neon(config.databaseUrl);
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
        sender TEXT NOT NULL DEFAULT 'local',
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
      ALTER TABLE entries ADD COLUMN IF NOT EXISTS sender TEXT NOT NULL DEFAULT 'local'
    `;
    await this.sql`CREATE INDEX IF NOT EXISTS idx_entries_timestamp ON entries(timestamp DESC)`;
    await this.sql`CREATE INDEX IF NOT EXISTS idx_entries_category ON entries(category)`;
    await this.sql`
      CREATE INDEX IF NOT EXISTS idx_entries_sender_timestamp ON entries(sender, timestamp DESC)
    `;
    log.debug("Database migrated", this.debug);
  }

  async insert(entry: Omit<Entry, "id">): Promise<Entry> {
    const id = newEntryId();
    const embeddingJson = entry.embedding ? JSON.stringify(entry.embedding) : null;

    await this.sql`
      INSERT INTO entries (id, sender, text, timestamp, date_str, category, sentiment, tags, embedding)
      VALUES (
        ${id},
        ${entry.sender},
        ${entry.text},
        ${entry.timestamp},
        ${entry.date_str},
        ${entry.category},
        ${entry.sentiment},
        ${JSON.stringify(entry.tags)},
        ${embeddingJson}
      )
    `;

    log.debug(`Inserted entry ${id} (${entry.text.length} chars)`, this.debug);
    return { ...entry, id };
  }

  async getRecent(sender: string, limit = 20): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT * FROM entries WHERE sender = ${sender}
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getSince(sender: string, since: number, limit = 100): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT * FROM entries
      WHERE sender = ${sender} AND timestamp >= ${since}
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getByCategory(sender: string, category: EntryCategory, limit = 20): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT * FROM entries
      WHERE sender = ${sender} AND category = ${category}
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async searchText(sender: string, query: string, limit = 10): Promise<Entry[]> {
    const pattern = `%${escapeLike(query)}%`;
    const rows = (await this.sql`
      SELECT * FROM entries
      WHERE sender = ${sender} AND text ILIKE ${pattern} ESCAPE '\\'
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getAllWithEmbeddings(sender: string): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT * FROM entries
      WHERE sender = ${sender} AND embedding IS NOT NULL
      ORDER BY timestamp DESC
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getAllTimestamps(sender: string): Promise<number[]> {
    const rows = (await this.sql`
      SELECT timestamp FROM entries WHERE sender = ${sender} ORDER BY timestamp ASC
    `) as Array<{ timestamp: number | string }>;
    return rows.map((row) => Number(row.timestamp));
  }

  async count(sender?: string): Promise<number> {
    const rows = sender
      ? ((await this.sql`
          SELECT COUNT(*)::int AS count FROM entries WHERE sender = ${sender}
        `) as Array<{ count: number }>)
      : ((await this.sql`
          SELECT COUNT(*)::int AS count FROM entries
        `) as Array<{ count: number }>);
    return rows[0]?.count ?? 0;
  }

  async getTagCounts(sender: string): Promise<Map<string, number>> {
    const entries = await this.getRecent(sender, 200);
    const tagMap = new Map<string, number>();
    for (const entry of entries) {
      for (const tag of entry.tags) tagMap.set(tag, (tagMap.get(tag) ?? 0) + 1);
    }
    return tagMap;
  }

  async close(): Promise<void> {
    log.debug("Neon client released", this.debug);
  }
}
