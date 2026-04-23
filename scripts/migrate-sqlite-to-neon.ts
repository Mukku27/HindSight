/**
 * One-time migration: copy entries from the legacy local SQLite database
 * into a Neon Postgres database.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... \
 *   SQLITE_PATH=./data/reflect.db \
 *   bun run scripts/migrate-sqlite-to-neon.ts
 */

import { Database } from "bun:sqlite";
import { neon } from "@neondatabase/serverless";
import { resolve } from "path";
import type { EntryRow } from "../src/types/index.js";

const BATCH_SIZE = 50;

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  const sqlitePath = resolve(process.env.SQLITE_PATH ?? "./data/reflect.db");

  if (!databaseUrl) {
    console.error("DATABASE_URL is required (Neon pooled connection string).");
    process.exit(1);
  }

  console.log(`Reading from SQLite: ${sqlitePath}`);
  const sqlite = new Database(sqlitePath, { readonly: true });
  const rows = sqlite
    .query<EntryRow, []>(`SELECT * FROM entries ORDER BY timestamp ASC`)
    .all();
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
      text TEXT NOT NULL,
      timestamp BIGINT NOT NULL,
      date_str TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      sentiment TEXT NOT NULL DEFAULT 'neutral',
      tags TEXT NOT NULL DEFAULT '[]',
      embedding TEXT
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_entries_timestamp ON entries(timestamp DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_entries_category ON entries(category)`;

  let inserted = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map((row) => {
        const ts =
          typeof row.timestamp === "string" ? Number(row.timestamp) : row.timestamp;
        return sql`
          INSERT INTO entries (id, text, timestamp, date_str, category, sentiment, tags, embedding)
          VALUES (
            ${row.id},
            ${row.text},
            ${ts},
            ${row.date_str},
            ${row.category},
            ${row.sentiment},
            ${row.tags},
            ${row.embedding}
          )
          ON CONFLICT (id) DO UPDATE SET
            text = EXCLUDED.text,
            timestamp = EXCLUDED.timestamp,
            date_str = EXCLUDED.date_str,
            category = EXCLUDED.category,
            sentiment = EXCLUDED.sentiment,
            tags = EXCLUDED.tags,
            embedding = EXCLUDED.embedding
        `;
      })
    );
    inserted += batch.length;
    console.log(`  Migrated ${inserted}/${rows.length}`);
  }

  const [{ count }] = (await sql`SELECT COUNT(*)::int AS count FROM entries`) as {
    count: number;
  }[];
  console.log(`\nDone. Neon now contains ${count} entries.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
