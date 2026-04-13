import { Database } from "bun:sqlite";
import { randomUUID } from "crypto";
import type { Entry, EntryRow, EntryCategory, Sentiment, ReflectConfig } from "../types/index.js";
import { log } from "../utils/logger.js";

export class Store {
  private db: Database;
  private debug: boolean;

  constructor(config: ReflectConfig) {
    this.debug = config.debug;
    this.db = new Database(config.dbPath, { create: true });
    this.db.run("PRAGMA journal_mode = WAL");
    this.db.run("PRAGMA foreign_keys = ON");
    this.migrate();
    log.debug(`Database opened at ${config.dbPath}`, this.debug);
  }

  private migrate() {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS entries (
        id TEXT PRIMARY KEY,
        text TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        date_str TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        sentiment TEXT NOT NULL DEFAULT 'neutral',
        tags TEXT NOT NULL DEFAULT '[]',
        embedding TEXT
      )
    `);

    this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_entries_timestamp ON entries(timestamp DESC)
    `);

    this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_entries_category ON entries(category)
    `);

    log.debug("Database migrated", this.debug);
  }

  // ─── Write ──────────────────────────────────────────────

  insert(entry: Omit<Entry, "id">): Entry {
    const id = randomUUID().slice(0, 8);
    const row = {
      id,
      text: entry.text,
      timestamp: entry.timestamp,
      date_str: entry.date_str,
      category: entry.category,
      sentiment: entry.sentiment,
      tags: JSON.stringify(entry.tags),
      embedding: entry.embedding ? JSON.stringify(entry.embedding) : null,
    };

    this.db.run(
      `INSERT INTO entries (id, text, timestamp, date_str, category, sentiment, tags, embedding)
       VALUES ($id, $text, $timestamp, $date_str, $category, $sentiment, $tags, $embedding)`,
      {
        $id: row.id,
        $text: row.text,
        $timestamp: row.timestamp,
        $date_str: row.date_str,
        $category: row.category,
        $sentiment: row.sentiment,
        $tags: row.tags,
        $embedding: row.embedding,
      }
    );

    log.debug(`Inserted entry ${id}: "${entry.text.slice(0, 40)}..."`, this.debug);
    return { ...entry, id };
  }

  // ─── Read ───────────────────────────────────────────────

  getRecent(limit: number = 20): Entry[] {
    const rows = this.db
      .query<EntryRow, []>(
        `SELECT * FROM entries ORDER BY timestamp DESC LIMIT ${limit}`
      )
      .all();
    return rows.map(this.rowToEntry);
  }

  getSince(since: number, limit: number = 100): Entry[] {
    const rows = this.db
      .query<EntryRow, [number]>(
        `SELECT * FROM entries WHERE timestamp >= ? ORDER BY timestamp DESC LIMIT ${limit}`
      )
      .all(since);
    return rows.map(this.rowToEntry);
  }

  getByCategory(category: EntryCategory, limit: number = 20): Entry[] {
    const rows = this.db
      .query<EntryRow, [string]>(
        `SELECT * FROM entries WHERE category = ? ORDER BY timestamp DESC LIMIT ${limit}`
      )
      .all(category);
    return rows.map(this.rowToEntry);
  }

  searchText(query: string, limit: number = 10): Entry[] {
    const rows = this.db
      .query<EntryRow, [string]>(
        `SELECT * FROM entries WHERE text LIKE ? ORDER BY timestamp DESC LIMIT ${limit}`
      )
      .all(`%${query}%`);
    return rows.map(this.rowToEntry);
  }

  getAllWithEmbeddings(): Entry[] {
    const rows = this.db
      .query<EntryRow, []>(
        `SELECT * FROM entries WHERE embedding IS NOT NULL ORDER BY timestamp DESC`
      )
      .all();
    return rows.map(this.rowToEntry);
  }

  getAllTimestamps(): number[] {
    const rows = this.db
      .query<{ timestamp: number }, []>(
        `SELECT timestamp FROM entries ORDER BY timestamp ASC`
      )
      .all();
    return rows.map((r) => r.timestamp);
  }

  count(): number {
    const row = this.db
      .query<{ count: number }, []>(`SELECT COUNT(*) as count FROM entries`)
      .get();
    return row?.count ?? 0;
  }

  getTagCounts(): Map<string, number> {
    const entries = this.getRecent(200);
    const tagMap = new Map<string, number>();
    for (const entry of entries) {
      for (const tag of entry.tags) {
        tagMap.set(tag, (tagMap.get(tag) ?? 0) + 1);
      }
    }
    return tagMap;
  }

  // ─── Helpers ────────────────────────────────────────────

  private rowToEntry(row: EntryRow): Entry {
    return {
      id: row.id,
      text: row.text,
      timestamp: row.timestamp,
      date_str: row.date_str,
      category: row.category as EntryCategory,
      sentiment: row.sentiment as Sentiment,
      tags: JSON.parse(row.tags),
      embedding: row.embedding ? JSON.parse(row.embedding) : undefined,
    };
  }

  close() {
    this.db.close();
    log.debug("Database closed", this.debug);
  }
}
