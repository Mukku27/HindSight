/**
 * Copy entries from a legacy SQLite database into Neon.
 *
 *   DATABASE_URL=postgresql://... SQLITE_PATH=./data/reflect.db bun run migrate:sqlite
 */

import { Database } from "bun:sqlite";
import { neon } from "@neondatabase/serverless";
import { resolve } from "node:path";

const BATCH_SIZE = 50;

interface SqliteEntry {
  id: string;
  text: string;
  timestamp: number | string;
  date_str: string;
  category: string;
  sentiment: string;
  tags: string;
  embedding: string | null;
  sender?: string | null;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  const sqlitePath = resolve(process.env.SQLITE_PATH ?? "./data/reflect.db");

  if (!databaseUrl) {
    console.error("DATABASE_URL is required (Neon pooled connection string).");
    process.exit(1);
  }

  console.log(`Reading SQLite: ${sqlitePath}`);
  const sqlite = new Database(sqlitePath, { readonly: true });
  const rows = sqlite.query<SqliteEntry, []>(`SELECT * FROM entries ORDER BY timestamp ASC`).all();
  sqlite.close();

  if (rows.length === 0) {
    console.log("No rows to migrate.");
    return;
  }

  console.log(`Read ${rows.length} entries. Connecting to Neon...`);
  const sql = neon(databaseUrl);

  await sql`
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
  await sql`ALTER TABLE entries ADD COLUMN IF NOT EXISTS sender TEXT NOT NULL DEFAULT 'local'`;
  await sql`CREATE INDEX IF NOT EXISTS idx_entries_timestamp ON entries(timestamp DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_entries_category ON entries(category)`;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_entries_sender_timestamp ON entries(sender, timestamp DESC)
  `;

  let inserted = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map((row) => {
        const timestamp = typeof row.timestamp === "string" ? Number(row.timestamp) : row.timestamp;
        const sender = row.sender?.trim() || "local";
        return sql`
          INSERT INTO entries (id, sender, text, timestamp, date_str, category, sentiment, tags, embedding)
          VALUES (
            ${row.id},
            ${sender},
            ${row.text},
            ${timestamp},
            ${row.date_str},
            ${row.category},
            ${row.sentiment},
            ${row.tags},
            ${row.embedding}
          )
          ON CONFLICT (id) DO UPDATE SET
            sender = EXCLUDED.sender,
            text = EXCLUDED.text,
            timestamp = EXCLUDED.timestamp,
            date_str = EXCLUDED.date_str,
            category = EXCLUDED.category,
            sentiment = EXCLUDED.sentiment,
            tags = EXCLUDED.tags,
            embedding = EXCLUDED.embedding
        `;
      }),
    );
    inserted += batch.length;
    console.log(`  Migrated ${inserted}/${rows.length}`);
  }

  const counts = (await sql`SELECT COUNT(*)::int AS count FROM entries`) as Array<{ count: number }>;
  console.log(`\nDone. Neon now contains ${counts[0]?.count ?? 0} entries.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
