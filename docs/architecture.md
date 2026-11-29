# Architecture

Reflect is a single Bun process. The iMessage adapter is one edge. The journal, the model, and search do not import it.

```
iMessage or REPL
       │
       ▼
 inbound policy          one journal per sender
       │                 skip groups, reactions, self, other numbers
       ▼
 command router
       ├─ log ── classify ── embed ── insert ── similar-entry hint
       ├─ reflect / week / mood / search ── read ── write a short reply
       └─ streak / tags / help ── read only
```

## Boundaries

| Module | Owns | Does not own |
| --- | --- | --- |
| `src/messaging/imessage.ts` | Photon `IMessageSDK`: poll, send, close | Commands, storage, prompts |
| `src/agent.ts` | Dedupe, routing, shutdown, reply clamp | SQL, HTTP |
| `src/memory/store.ts` | `JournalStore` | Which database is configured |
| `src/memory/neon-store.ts` | Schema, pgvector search | Prompt text |
| `src/memory/memory-store.ts` | In-process journal for tests and offline use | Persistence |
| `src/llm` | Groq, or the local heuristic when no key is set | When to call the model |

`bun start` is the only entry that constructs `IMessageTransport`. `bun run chat` and `bun run demo` call `createAgent` and `processText`. That is why CI runs on Linux.

## Storage

Fresh databases get:

```sql
CREATE EXTENSION IF NOT EXISTS vector;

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
);
```

An existing table that still stores embeddings as JSON text is converted in place. Each value is parsed in the app and written with a cast. Rows that are not 768 finite numbers are copied to `embedding_legacy` before the old text column is dropped, so a bad value does not fail the migration and does not disappear. Converted rows are labeled `gemini-embedding-001`, which is the model that wrote them.

An HNSW index on `embedding` uses `vector_cosine_ops`. If the server cannot build that index, search falls back to a sequential scan. A personal journal is small enough that the scan is still interactive. The index is there so the same query does not get slower as the table grows.

Reads that render a reply do not select the vector column.

## Search

`Retrieval.hybridSearch` runs two lookups:

1. **Semantic.** Embed the query with the active embedder. Ask the store for the nearest rows from that sender whose `embedding_model` matches, with cosine similarity above 0.3. Neon expresses that as `1 - (embedding <=> $vector)`. The memory store computes the same score in process.
2. **Keyword.** Literal substring, case-insensitive. `%` and `_` in the query are escaped so they are not wildcards.

Semantic hits come first. Keyword hits fill anything semantic missed. The combined list is deduped and capped.

Cosine similarity from a different model is not meaningful, so the model name is stored next to the vector and required at query time. Changing `EMBEDDING_MODEL` starts a new space. Old rows remain searchable by keyword. They are not silently ranked against the new vectors.

The column width is fixed at 768. `EMBEDDING_DIMS` has to match. Gemini's embedding model can emit that width directly, which is the setting Reflect requests.

## Related entries

After a successful embed, `findRelated` looks for another row from the same sender with similarity above 0.84, excluding the row just inserted. The reply gains one line with the age and a short snippet. The threshold is high on purpose: a weak neighbor would make ordinary notes look like echoes of each other.

## Local mode

With no API keys and no `DATABASE_URL`, the runtime uses:

- `HeuristicModel` for classification and short summaries
- `HashEmbedder` for a stable bag-of-tokens vector
- `MemoryStore` for the journal

That path is what `bun test` and `bun run demo` exercise. It is not a substitute for Groq and Gemini. It exists so the command loop, sender isolation, and search wiring can be reviewed without credentials or a Mac.

## What the watcher will not do

- Read a group chat into the journal.
- Reply to a reaction, an empty message, or a message sent from the same Mac account.
- Reply to a sender other than `WATCHER_PHONE` when that variable is set.
- Log the message body at info level. Debug mode keeps a short prefix.

Phone numbers in logs keep the last two digits. Connection strings and API keys are stripped from error text when they match the configured values.

Groq and Gemini calls retry timeouts, 429s, and 5xx responses with a short backoff. A 4xx other than 408 or 429 is returned immediately.

When nudges are enabled, each sender's last message time and last nudge time are stored in `sender_activity`. A restart restores that row for `WATCHER_PHONE` and can send the check-in on startup if the silence threshold has already passed. The scheduler does not invent a last-seen time for someone it has never heard from.
