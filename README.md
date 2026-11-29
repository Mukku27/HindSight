# Reflect

A journal that texts you back with insights.

Text Reflect a thought, a win, a frustration, or a decision. It stores the entry, classifies it, and embeds it for later search. Text `reflect` and it writes back with patterns and a next step drawn from what you actually logged.

The watcher runs on your Mac through [Photon imessage-kit](https://github.com/photon-hq/imessage-kit). Entries and embeddings live in [Neon](https://neon.tech) Postgres. Classification, reflection, and summaries use [Groq](https://console.groq.com). Embeddings use [Gemini](https://aistudio.google.com/apikey).

## Why texting

A journal that needs its own app gets abandoned. Reflect sits in iMessage, which is already open. There is no separate timeline to check and no editor to launch. You send a message. Reflect answers in the same thread.

The longer you use it, the more specific the replies get. Each entry is classified, tagged, and embedded. Reflection and search read that history instead of giving generic advice.

## What a session looks like

```
You:     Finally shipped the auth flow after 3 days of debugging
Reflect: 🏆 Logged as win. Tags: shipping, auth, debugging. (Entry #42)

You:     reflect
Reflect: You've been shipping consistently but your frustration entries
         cluster around CI and pipeline issues. The wins that follow long
         debugging sessions seem to cost you the next morning.
         Is the 3am pattern worth the next-day cost?

You:     search burnout
Reflect: Found 4 entries over 12 days about late nights and sustainability.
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

Messages shorter than 3 characters are refused. Classification uses the first 2,000 characters. The full text is what gets stored.

## Stack

| Piece | Choice | Role |
| --- | --- | --- |
| Messaging | [Photon imessage-kit](https://github.com/photon-hq/imessage-kit) | Read and send iMessage from the Mac that owns the Messages database |
| Runtime | [Bun](https://bun.sh) | TypeScript runtime |
| Model | Groq, OpenAI-compatible chat completions | Classification and written replies |
| Embeddings | Gemini `gemini-embedding-001` at 768 dimensions | Semantic search |
| Database | Neon Postgres via `@neondatabase/serverless` | Entries and embeddings |

The default Groq and Gemini models have free tiers. Swap `GROQ_MODEL` if you want a smaller, faster model.

## Prerequisites

- macOS with iMessage signed in. Photon reads `~/Library/Messages/chat.db`, so this process has to run on that Mac.
- [Bun](https://bun.sh) 1.0 or newer.
- Full Disk Access for the terminal you use to launch Reflect (System Settings → Privacy & Security → Full Disk Access). Without it, imessage-kit cannot open the Messages database.

## Install

```bash
git clone https://github.com/Mukku27/Reflect.git
cd Reflect
bun install
cp .env.example .env
```

Add three values to `.env`:

1. **Groq** — [console.groq.com](https://console.groq.com) → API Keys.
2. **Gemini** — [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
3. **Neon** — [neon.tech](https://neon.tech) → create a project → copy the **pooled** connection string (`-pooler` in the host) into `DATABASE_URL`.

Set `WATCHER_PHONE` to your own number if other people can text that Mac. When it is empty, Reflect replies to every direct message.

## Run

```bash
bun start
```

Text the iMessage account on that Mac. `bun run dev` restarts the process when files change.

Stop it with Ctrl+C. Reflect closes the watcher and the database client on `SIGINT` and `SIGTERM`.

## Try the pipeline without iMessage

`examples/demo.ts` drives the same command router without opening Messages. It still needs the API keys and `DATABASE_URL`, and it writes real entries.

```bash
bun run seed
bun run demo
```

`seed` inserts a fixed set of classified entries so `reflect`, `mood`, and `search` have something to read. Those seed rows do not have embeddings until a later message is logged through the model.

## Import a SQLite journal

An older local database can be copied into Neon once:

```bash
DATABASE_URL=postgresql://... SQLITE_PATH=./data/reflect.db bun run migrate:sqlite
```

The script is idempotent on `id`. It does not delete the SQLite file.

## Architecture

```
iMessage → Photon watcher → command router
                               ├─ log → Groq classify → Gemini embed → Neon
                               ├─ reflect / week / mood / search → Neon → Groq
                               └─ streak / tags / help → Neon only
```

Search is hybrid. Semantic search embeds the query and ranks stored vectors with cosine similarity. Keyword search uses `ILIKE`. Semantic hits are kept first, then keyword hits fill gaps. Scores at or below 0.3 are dropped.

Replies are prompted to stay short enough to read as a text. Classification temperature is low. Reflection temperature is higher, and the prompt has to cite the entries it was given.

Proactive nudges are off unless `NUDGE_ENABLED=true`. The scheduler then texts `WATCHER_PHONE` after `NUDGE_THRESHOLD_HOURS` of silence.

## Project layout

```
src/
├── index.ts                 # process entry
├── agent.ts                 # watcher, dedupe, routing
├── nudge.ts                 # optional check-in scheduler
├── commands/                # one handler per command
├── llm/                     # Groq client and prompts
├── memory/                  # Neon store, embeddings, hybrid search
├── types/
└── utils/
examples/                    # seed data and a scripted demo
scripts/migrate-sqlite-to-neon.ts
```

## Configuration

See `.env.example`. Names that matter:

| Variable | Required | Default |
| --- | --- | --- |
| `GROQ_API_KEY` | yes | — |
| `GEMINI_API_KEY` | yes | — |
| `DATABASE_URL` | yes | Neon pooled URL |
| `GROQ_MODEL` | no | `llama-3.3-70b-versatile` |
| `EMBEDDING_MODEL` | no | `gemini-embedding-001` |
| `EMBEDDING_DIMS` | no | `768` |
| `POLL_INTERVAL` | no | `2000` |
| `WATCHER_PHONE` | no | reply to every DM |
| `DEBUG` | no | `false` |
| `NUDGE_ENABLED` | no | `false` |
| `NUDGE_THRESHOLD_HOURS` | no | `24` |
| `NUDGE_CHECK_INTERVAL_MS` | no | `3600000` |

## Privacy

Journal text and embeddings are stored in the database you configure. API keys stay in the environment. Reflect logs the database host, not the connection string. Set `WATCHER_PHONE` before you run this on a Mac that receives messages from anyone else. Full Disk Access lets this process read the local Messages database. Do not grant that permission to a terminal you do not trust.

Security reporting is in [SECURITY.md](SECURITY.md). Local development is in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT

Built by [Mukesh Vemulapalli](https://github.com/Mukku27).
