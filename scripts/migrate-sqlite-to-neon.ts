/**
 * Copy entries from a legacy SQLite database into Neon.
 *
 *   DATABASE_URL=postgresql://... SQLITE_PATH=./data/hindsight.db bun run migrate:sqlite
 */

import { Database } from "bun:sqlite";
import { resolve } from "node:path";
import { neon } from "@neondatabase/serverless";
import { migrateSchema } from "../src/memory/neon-store.js";
import { vectorLiteralFromStored } from "../src/memory/vector.js";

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
  const sqlitePath = resolve(process.env.SQLITE_PATH ?? "./data/hindsight.db");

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
  await migrateSchema(sql, { databaseUrl });

  let inserted = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map((row) => {
        const timestamp = typeof row.timestamp === "string" ? Number(row.timestamp) : row.timestamp;
        const sender = row.sender?.trim() || "local";
        const vector = vectorLiteralFromStored(row.embedding);
        if (row.embedding && !vector) {
          console.warn(`Skipping the embedding for ${row.id}; it is not a 768-d vector.`);
        }
        const literal = vector?.literal ?? null;
        const model = vector?.model ?? null;
        if (literal) {
          return sql`
            INSERT INTO entries (
              id, sender, text, timestamp, date_str, category, sentiment, tags, embedding, embedding_model
            )
            VALUES (
              ${row.id}, ${sender}, ${row.text}, ${timestamp}, ${row.date_str},
              ${row.category}, ${row.sentiment}, ${row.tags}, ${literal}::vector, ${model}
            )
            ON CONFLICT (id) DO UPDATE SET
              sender = EXCLUDED.sender,
              text = EXCLUDED.text,
              timestamp = EXCLUDED.timestamp,
              date_str = EXCLUDED.date_str,
              category = EXCLUDED.category,
              sentiment = EXCLUDED.sentiment,
              tags = EXCLUDED.tags,
              embedding = EXCLUDED.embedding,
              embedding_model = EXCLUDED.embedding_model
          `;
        }
        return sql`
          INSERT INTO entries (
            id, sender, text, timestamp, date_str, category, sentiment, tags, embedding, embedding_model
          )
          VALUES (
            ${row.id}, ${sender}, ${row.text}, ${timestamp}, ${row.date_str},
            ${row.category}, ${row.sentiment}, ${row.tags}, NULL, NULL
          )
          ON CONFLICT (id) DO UPDATE SET
            sender = EXCLUDED.sender,
            text = EXCLUDED.text,
            timestamp = EXCLUDED.timestamp,
            date_str = EXCLUDED.date_str,
            category = EXCLUDED.category,
            sentiment = EXCLUDED.sentiment,
            tags = EXCLUDED.tags,
            embedding = NULL,
            embedding_model = NULL
        `;
      }),
    );
    inserted += batch.length;
    console.log(`  Migrated ${inserted}/${rows.length}`);
  }

  const counts = (await sql`SELECT COUNT(*)::int AS count FROM entries`) as Array<{
    count: number;
  }>;
  console.log(`\nDone. Neon now contains ${counts[0]?.count ?? 0} entries.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
