import { type NeonQueryFunction, neon } from "@neondatabase/serverless";
import type { Entry, EntryCategory, EntryRow, ReflectConfig } from "../types/index.js";
import { log } from "../utils/logger.js";
import { redactSecrets } from "../utils/redact.js";
import { escapeLike } from "../utils/text.js";
import {
  type JournalStore,
  newEntryId,
  rowToEntry,
  type ScoredEntry,
  type SenderActivity,
} from "./store.js";
import { toVectorLiteral, VECTOR_DIMENSIONS, vectorLiteralFromStored } from "./vector.js";

type Sql = NeonQueryFunction<false, false>;

export class NeonStore implements JournalStore {
  private sql: Sql;
  private debug: boolean;
  private databaseUrl: string;
  private dimensions: number;
  private initialized = false;

  constructor(config: ReflectConfig) {
    this.debug = config.debug;
    this.databaseUrl = config.databaseUrl;
    this.dimensions = config.embeddingDimensions;
    this.sql = neon(config.databaseUrl);
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.dimensions !== VECTOR_DIMENSIONS) {
      throw new Error(
        `EMBEDDING_DIMS must be ${VECTOR_DIMENSIONS} so embeddings fit the pgvector column.`,
      );
    }
    await migrateSchema(this.sql, { debug: this.debug, databaseUrl: this.databaseUrl });
    this.initialized = true;
  }

  async insert(entry: Omit<Entry, "id">): Promise<Entry> {
    const id = newEntryId();
    const tags = JSON.stringify(entry.tags);
    const model = entry.embedding ? (entry.embeddingModel ?? null) : null;

    if (entry.embedding) {
      const literal = toVectorLiteral(entry.embedding);
      await this.sql`
        INSERT INTO entries (
          id, sender, text, timestamp, date_str, category, sentiment, tags, embedding, embedding_model
        )
        VALUES (
          ${id},
          ${entry.sender},
          ${entry.text},
          ${entry.timestamp},
          ${entry.date_str},
          ${entry.category},
          ${entry.sentiment},
          ${tags},
          ${literal}::vector,
          ${model}
        )
      `;
    } else {
      await this.sql`
        INSERT INTO entries (
          id, sender, text, timestamp, date_str, category, sentiment, tags, embedding, embedding_model
        )
        VALUES (
          ${id},
          ${entry.sender},
          ${entry.text},
          ${entry.timestamp},
          ${entry.date_str},
          ${entry.category},
          ${entry.sentiment},
          ${tags},
          NULL,
          NULL
        )
      `;
    }

    log.debug(`Inserted entry ${id} (${entry.text.length} chars)`, this.debug);
    return { ...entry, id };
  }

  async getRecent(sender: string, limit = 20): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT id, sender, text, timestamp, date_str, category, sentiment, tags, embedding_model
      FROM entries WHERE sender = ${sender}
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getSince(sender: string, since: number, limit = 100): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT id, sender, text, timestamp, date_str, category, sentiment, tags, embedding_model
      FROM entries
      WHERE sender = ${sender} AND timestamp >= ${since}
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async getByCategory(sender: string, category: EntryCategory, limit = 20): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT id, sender, text, timestamp, date_str, category, sentiment, tags, embedding_model
      FROM entries
      WHERE sender = ${sender} AND category = ${category}
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async searchText(sender: string, query: string, limit = 10): Promise<Entry[]> {
    const pattern = `%${escapeLike(query)}%`;
    const rows = (await this.sql`
      SELECT id, sender, text, timestamp, date_str, category, sentiment, tags, embedding_model
      FROM entries
      WHERE sender = ${sender} AND text ILIKE ${pattern} ESCAPE '\\'
      ORDER BY timestamp DESC LIMIT ${limit}
    `) as EntryRow[];
    return rows.map(rowToEntry);
  }

  async searchByEmbedding(
    sender: string,
    embedding: number[],
    model: string,
    topK: number,
    minScore: number,
  ): Promise<ScoredEntry[]> {
    const literal = toVectorLiteral(embedding);
    const rows = (await this.sql`
      SELECT id, sender, text, timestamp, date_str, category, sentiment, tags, embedding_model,
             (1 - (embedding <=> ${literal}::vector)) AS score
      FROM entries
      WHERE sender = ${sender}
        AND embedding IS NOT NULL
        AND embedding_model = ${model}
        AND (1 - (embedding <=> ${literal}::vector)) > ${minScore}
      ORDER BY embedding <=> ${literal}::vector
      LIMIT ${topK}
    `) as Array<EntryRow & { score: number | string }>;

    return rows.map((row) => ({
      entry: rowToEntry({ ...row, embedding: null }),
      score: Number(row.score),
    }));
  }

  async getAllWithEmbeddings(sender: string): Promise<Entry[]> {
    const rows = (await this.sql`
      SELECT id, sender, text, timestamp, date_str, category, sentiment, tags, embedding_model,
             embedding::text AS embedding
      FROM entries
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
      : ((await this.sql`SELECT COUNT(*)::int AS count FROM entries`) as Array<{ count: number }>);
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

  async getActivity(sender: string): Promise<SenderActivity | null> {
    const rows = (await this.sql`
      SELECT last_seen, last_nudged
      FROM sender_activity
      WHERE sender = ${sender}
    `) as Array<{ last_seen: number | string; last_nudged: number | string | null }>;
    const row = rows[0];
    if (!row) return null;
    return {
      lastSeen: Number(row.last_seen),
      lastNudged: row.last_nudged === null ? null : Number(row.last_nudged),
    };
  }

  async saveActivity(sender: string, activity: SenderActivity): Promise<void> {
    await this.sql`
      INSERT INTO sender_activity (sender, last_seen, last_nudged)
      VALUES (${sender}, ${activity.lastSeen}, ${activity.lastNudged})
      ON CONFLICT (sender) DO UPDATE SET
        last_seen = EXCLUDED.last_seen,
        last_nudged = EXCLUDED.last_nudged
    `;
  }

  async close(): Promise<void> {
    log.debug("Neon client released", this.debug);
  }
}

export async function migrateSchema(
  sql: Sql,
  options: { debug?: boolean; databaseUrl?: string } = {},
): Promise<void> {
  try {
    await sql`CREATE EXTENSION IF NOT EXISTS vector`;
  } catch (err) {
    throw new Error(
      `Postgres needs the pgvector extension before HindSight can store embeddings. ${safeMessage(err, options.databaseUrl)}`,
    );
  }

  const tables = (await sql`
    SELECT 1 AS present
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'entries'
  `) as Array<{ present: number }>;

  if (tables.length === 0) {
    await sql`
      CREATE TABLE entries (
        id TEXT PRIMARY KEY,
        sender TEXT NOT NULL DEFAULT 'local',
        text TEXT NOT NULL,
        timestamp BIGINT NOT NULL,
        date_str TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        sentiment TEXT NOT NULL DEFAULT 'neutral',
        tags TEXT NOT NULL DEFAULT '[]',
        embedding vector(768),
        embedding_model TEXT
      )
    `;
  } else {
    await sql`ALTER TABLE entries ADD COLUMN IF NOT EXISTS sender TEXT NOT NULL DEFAULT 'local'`;
    await sql`ALTER TABLE entries ADD COLUMN IF NOT EXISTS embedding_model TEXT`;
    await convertEmbeddingColumn(sql);
  }

  await sql`CREATE INDEX IF NOT EXISTS idx_entries_timestamp ON entries(timestamp DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_entries_category ON entries(category)`;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_entries_sender_timestamp ON entries(sender, timestamp DESC)
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS sender_activity (
      sender TEXT PRIMARY KEY,
      last_seen BIGINT NOT NULL,
      last_nudged BIGINT
    )
  `;

  try {
    await sql`
      CREATE INDEX IF NOT EXISTS idx_entries_embedding_hnsw
      ON entries USING hnsw (embedding vector_cosine_ops)
    `;
  } catch (err) {
    log.warn(
      `Vector index was not created. Similarity search still works with a table scan. ${safeMessage(err, options.databaseUrl)}`,
    );
  }

  log.debug("Database migrated", options.debug ?? false);
}

async function convertEmbeddingColumn(sql: Sql): Promise<void> {
  const columns = (await sql`
    SELECT column_name, udt_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'entries'
      AND column_name IN ('embedding', 'embedding_vec')
  `) as Array<{ column_name: string; udt_name: string }>;

  const embedding = columns.find((column) => column.column_name === "embedding");
  const pending = columns.find((column) => column.column_name === "embedding_vec");

  if (!embedding && pending?.udt_name === "vector") {
    await sql`ALTER TABLE entries RENAME COLUMN embedding_vec TO embedding`;
    return;
  }

  if (!embedding) {
    await sql`ALTER TABLE entries ADD COLUMN embedding vector(768)`;
    return;
  }

  if (embedding.udt_name === "vector") return;
  if (embedding.udt_name !== "text" && embedding.udt_name !== "varchar") {
    throw new Error(`entries.embedding has unsupported type ${embedding.udt_name}.`);
  }

  await sql`ALTER TABLE entries ADD COLUMN IF NOT EXISTS embedding_vec vector(768)`;
  const stored = (await sql`
    SELECT id, embedding
    FROM entries
    WHERE embedding IS NOT NULL AND btrim(embedding) <> ''
  `) as Array<{ id: string; embedding: string }>;

  let skipped = 0;
  for (const row of stored) {
    const vector = vectorLiteralFromStored(row.embedding);
    if (!vector) {
      skipped++;
      continue;
    }
    await sql`
      UPDATE entries
      SET embedding_vec = ${vector.literal}::vector,
          embedding_model = ${vector.model}
      WHERE id = ${row.id}
    `;
  }

  if (skipped > 0) {
    await sql`ALTER TABLE entries ADD COLUMN IF NOT EXISTS embedding_legacy TEXT`;
    await sql`
      UPDATE entries
      SET embedding_legacy = embedding
      WHERE embedding_vec IS NULL AND embedding IS NOT NULL AND btrim(embedding) <> ''
    `;
    log.warn(
      `${skipped} embeddings were kept on embedding_legacy because they are not ${VECTOR_DIMENSIONS}-d vectors.`,
    );
  }

  await sql`ALTER TABLE entries DROP COLUMN embedding`;
  await sql`ALTER TABLE entries RENAME COLUMN embedding_vec TO embedding`;
}

function safeMessage(err: unknown, databaseUrl?: string): string {
  const message = err instanceof Error ? err.message : String(err);
  return redactSecrets(message, [databaseUrl]).slice(0, 180);
}
