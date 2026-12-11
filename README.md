# HindSight

[![CI](https://github.com/Mukku27/HindSight/actions/workflows/ci.yml/badge.svg)](https://github.com/Mukku27/HindSight/actions/workflows/ci.yml)

A journal that texts you back with insights.

Text HindSight a thought, a win, a frustration, or a decision. It stores the entry, classifies it, and embeds it for later search. Text `reflect` and it writes back with patterns and a next step drawn from what you actually logged.

The watcher runs on your Mac through [Photon imessage-kit](https://github.com/photon-hq/imessage-kit). Each sender has a separate journal. Phone numbers are stored as digits with a leading `+`, so formatting differences still land in the same journal. Entries and embeddings live in [Neon](https://neon.tech) Postgres when `DATABASE_URL` is set. Classification, reflection, and summaries use [Groq](https://console.groq.com). Embeddings use [Gemini](https://aistudio.google.com/apikey).

Without those credentials, `bun run chat` and `bun run demo` still run. They use an in-memory journal, a small local classifier, and a hashing embedder so you can try the command loop before wiring providers.

## Why texting

A journal that needs its own app gets abandoned. HindSight sits in iMessage, which is already open. There is no separate timeline to check and no editor to launch. You send a message. HindSight answers in the same thread.

The longer you use it, the more specific the replies get. Each entry is classified, tagged, and embedded. Reflection and search read that history instead of giving generic advice.

## What a session looks like

```
You:       Finally shipped the auth flow after 3 days of debugging
HindSight: 🏆 Logged as win. Tags: shipping, auth, debugging. (Entry #42)

You:       reflect
HindSight: You've been shipping consistently but your frustration entries
           cluster around CI and pipeline issues. The wins that follow long
           debugging sessions seem to cost you the next morning.
           Is the 3am pattern worth the next-day cost?

You:       search burnout
HindSight: Found 4 entries over 12 days about late nights and sustainability.
           The tone shifts after you logged a goal about sleep.
```

## Commands

| Command | Shortcut | What it does |
| --- | --- | --- |
| *(any other text)* | — | Logs a journal entry and classifies it |
| `reflect` | `r` | Patterns, a connection, and one nudge from recent entries |
| `week` | `w` | Narrative summary of the past 7 days |
| `search <topic>` | `s <topic>` | Hybrid semantic and keyword search |
| `mood` | `m` | Sentiment arc over the past 14 days |
| `streak` | — | Logging consistency and totals |
| `tags` | — | Most common themes |
| `help` | `h` or `?` | Command list |

Messages shorter than 3 characters are refused. Classification and embedding use the first 2,000 characters and run together. The full text is what gets stored. A very similar earlier note, cosine above 0.84, adds one line to the reply. If that lookup fails, the entry is still saved.

## Stack

| Piece | Choice | Role |
| --- | --- | --- |
| Messaging | [Photon imessage-kit](https://github.com/photon-hq/imessage-kit) | Read and send iMessage from the Mac that owns the Messages database |
| Runtime | [Bun](https://bun.sh) | TypeScript runtime |
| Model | Groq, OpenAI-compatible chat completions | Classification and written replies |
| Embeddings | Gemini `gemini-embedding-001` at 768 dimensions | Semantic search |
| Database | Neon Postgres and pgvector | Entries, plus a `vector(768)` column and an HNSW index |

The default Groq and Gemini models have free tiers. Swap `GROQ_MODEL` if you want a smaller, faster model.

## Prerequisites

- macOS with iMessage signed in. Photon reads `~/Library/Messages/chat.db`, so this process has to run on that Mac.
- [Bun](https://bun.sh) 1.0 or newer.
- Full Disk Access for the terminal you use to launch HindSight (System Settings → Privacy & Security → Full Disk Access). Without it, imessage-kit cannot open the Messages database.

## Install

```bash
git clone https://github.com/Mukku27/HindSight.git
cd HindSight
bun install
cp .env.example .env
```

`bun run chat` works before any of this is filled in. Add three values to `.env` before `bun start`:

1. **Groq** — [console.groq.com](https://console.groq.com) → API Keys.
2. **Gemini** — [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
3. **Neon** — [neon.tech](https://neon.tech) → create a project → copy the **pooled** connection string (`-pooler` in the host) into `DATABASE_URL`.

Set `WATCHER_PHONE` to your own number if other people can text that Mac. When it is empty, HindSight replies to every direct message.

## Run

```bash
bun start
```

Text the iMessage account on that Mac. `bun run dev` restarts the process when files change.

Stop it with Ctrl+C. HindSight closes the watcher and the database client on `SIGINT` and `SIGTERM`.

## Try it without iMessage

```bash
bun run demo
bun run chat
```

`demo` prints a scripted session and exits. `chat` is a REPL. Both stay on this machine when Groq, Gemini, and Neon are unset. `bun run demo -- --cloud` uses `.env` and writes entries for the sender `demo`, so it does not mix into the `local` journal.

`bun run seed` inserts a fixed set of classified entries for the `local` sender. Those rows have no embeddings until a later message is logged through the embedding client. Seed requires `DATABASE_URL`.

## Import a SQLite journal

An older local database can be copied into Neon once:

```bash
DATABASE_URL=postgresql://... SQLITE_PATH=./data/hindsight.db bun run migrate:sqlite
```

The script is idempotent on `id`. It does not delete the SQLite file. JSON embeddings of 768 dimensions are copied into the pgvector column and tagged as `gemini-embedding-001`. Other shapes are imported without a vector. When `SQLITE_PATH` is unset, the script reads `./data/hindsight.db`.

## Architecture

```
iMessage or local REPL
        │
        ▼
  inbound policy ── skip own messages, reactions, group chats, other senders
        │
        ▼
  command router ── one journal per normalized sender
        ├─ log → classify + embed → store
        ├─ reflect / week / mood / search → store → model
        └─ streak / tags / help → store only
```

The iMessage adapter is the only module that imports Photon. The agent depends on a `Messenger` and a `JournalStore`, which is why the test suite, the eval, and the REPL can run on Linux.

Search is hybrid. On Neon, semantic search embeds the query and ranks rows with pgvector cosine distance (`<=>`), limited to vectors from the same embedding model. The in-memory store runs the same comparison in process. Keyword search is a literal substring match (`ILIKE` in Postgres, with `%` and `_` escaped). Semantic hits are kept first. Scores at or below 0.3 are dropped.

Vectors from a different model are not compared, so switching embedding models does not mix spaces. `EMBEDDING_DIMS` stays at 768 because that is the width of the Postgres column.

Replies are prompted to stay short enough to read as a text, then clamped before they are sent. Classification results are checked against the allowed categories, sentiments, and tag shape before they are stored. Groq and Gemini calls retry timeouts, HTTP 408, 429, and 5xx. Each attempt has its own timeout. A 429 honors `Retry-After` up to a cap.

Proactive nudges are off unless `NUDGE_ENABLED=true`. Last-seen and last-nudge times are persisted in `sender_activity`, so a restart restores `WATCHER_PHONE` and can send a check-in once `NUDGE_THRESHOLD_HOURS` of silence have passed. The scheduler does not invent a last-seen time for someone it has never heard from.

## Project layout

```
src/
├── index.ts                 # iMessage process entry
├── runtime.ts               # wires the model, embedder, and store
├── agent.ts                 # routing, dedupe, shutdown
├── messaging/               # Photon adapter and inbound policy
├── commands/                # one handler per command
├── llm/                     # Groq client, local heuristic, prompts
├── memory/                  # Neon and in-memory stores, embeddings, search
└── utils/
evals/                       # offline classification and retrieval scores
examples/                    # REPL, scripted demo, seed data
scripts/migrate-sqlite-to-neon.ts
docs/architecture.md
```

## Configuration

See `.env.example`. Names that matter:

| Variable | Required | Default |
| --- | --- | --- |
| `GROQ_API_KEY` | for `bun start` | local heuristic when empty |
| `GEMINI_API_KEY` | for `bun start` | hashing embedder when empty |
| `DATABASE_URL` | for `bun start` | in-memory store when empty |
| `GROQ_MODEL` | no | `llama-3.3-70b-versatile` |
| `EMBEDDING_MODEL` | no | `gemini-embedding-001` |
| `EMBEDDING_DIMS` | no | `768` |
| `POLL_INTERVAL` | no | `2000` |
| `WATCHER_PHONE` | no | reply to every DM |
| `DEBUG` | no | `false` |
| `NUDGE_ENABLED` | no | `false` |
| `NUDGE_THRESHOLD_HOURS` | no | `24` |
| `NUDGE_CHECK_INTERVAL_MS` | no | `3600000` |

Storage, search, and the local-mode boundary are written up in [docs/architecture.md](docs/architecture.md).

## Development

```bash
bun run check
bun run eval
```

`bun run check` typechecks, lints, and runs the unit tests. Those tests do not call Groq, Gemini, Neon, or iMessage. `bun run eval` scores the local classifier and hybrid search on fixed fixtures and fails if a gated score drops below the locked baseline. CI runs the check, the eval, and `bun run demo`.

The metrics, the fixture rules, and the current floors are in [evals/README.md](evals/README.md).

## Privacy

Journal text and embeddings are stored in the database you configure. API keys stay in the environment. HindSight logs the database host, not the connection string, and the log prefix is `[hindsight]`. Phone numbers in logs keep the last two digits. Set `WATCHER_PHONE` before you run this on a Mac that receives messages from anyone else. Full Disk Access lets this process read the local Messages database. Do not grant that permission to a terminal you do not trust.

Security reporting is in [SECURITY.md](SECURITY.md). Local development is in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT

Built by [Mukesh Vemulapalli](https://github.com/Mukku27).
