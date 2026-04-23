# Reflect

**A journal that texts you back with insights.**

Text Reflect anything — a thought, a win, a frustration, a decision. It remembers everything. Text `reflect` and it surfaces patterns and connections you wouldn't have seen yourself.

Built with [Photon imessage-kit](https://github.com/photon-hq/imessage-kit). The iMessage watcher runs on your Mac; entries and embeddings are persisted in a free [Neon](https://neon.tech) Postgres database, and LLM/embedding calls go to Groq and Gemini.

---

## Why

Every journaling app fails the same way: you stop opening it. Reflect lives where you already are — your texts. No app to open, no UI to navigate. Just type what's on your mind and send.

The agent gets smarter the more you use it. It classifies entries, tracks sentiment, generates embeddings for semantic search, and uses an LLM to find patterns across your entries that you'd never spot yourself.

---

## How It Works

```
You:     Finally shipped the auth flow after 3 days of debugging
Reflect: 🏆 Logged as win. Tags: shipping, auth, debugging. (Entry #42)

You:     reflect
Reflect: You've been shipping consistently but your frustration entries
         cluster around CI/pipeline issues. The wins that follow long
         debugging sessions seem to give you more energy than quick ones.
         Consider: is the 3am debugging pattern worth the next-day cost?

You:     search burnout
Reflect: Found 4 entries over 12 days mentioning late nights and
         sustainability. The pattern shifted after you logged a goal
         about sleep — entries got more positive after that.
```

---

## Stack

Everything runs on free tiers. No credit card needed anywhere.

| Component | Service | Free Tier |
|-----------|---------|-----------|
| LLM | [Groq](https://console.groq.com) (Llama 3.3 70B) | 30 RPM, 14,400 RPD |
| Embeddings | [Google Gemini](https://aistudio.google.com/apikey) (gemini-embedding-001) | 1,500 RPD |
| Storage | [Neon](https://neon.tech) Postgres via `@neondatabase/serverless` | 0.5 GB free, serverless |
| Messaging | [Photon imessage-kit](https://github.com/photon-hq/imessage-kit) | Open source |
| Runtime | [Bun](https://bun.sh) | Open source |

---

## Setup

### Prerequisites

- macOS with iMessage configured
- [Bun](https://bun.sh) >= 1.0.0
- Full Disk Access granted to your terminal (System Settings → Privacy & Security → Full Disk Access)

### Install

```bash
git clone https://github.com/Mukku27/reflect-agent.git
cd reflect-agent
bun install
```

### Configure

```bash
cp .env.example .env
```

Get your free credentials:
1. **Groq**: [console.groq.com](https://console.groq.com) → API Keys → Create
2. **Gemini**: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → Create API Key
3. **Neon**: [neon.tech](https://neon.tech) → Create project → copy the **pooled** connection string (ends in `-pooler.<region>.aws.neon.tech`) into `DATABASE_URL`

Add all three to `.env`.

### Migrating existing SQLite data (optional)

If you already have a local `./data/reflect.db` from an older version, copy it to Neon once:

```bash
DATABASE_URL=postgresql://... SQLITE_PATH=./data/reflect.db bun run migrate:sqlite
```

### Run

```bash
bun start
```

Reflect is now watching your iMessages. Text anything to the number associated with your Mac's iMessage to start journaling.

### Optional: Filter to one number

Set `WATCHER_PHONE=+1234567890` in `.env` to only respond to messages from a specific number (useful for testing).

---

## Commands

| Command | Shortcut | What it does |
|---------|----------|--------------|
| *(any text)* | — | Logs as a journal entry with auto-classification |
| `reflect` | `r` | Surfaces patterns and insights from recent entries |
| `week` | `w` | Narrative summary of your past 7 days |
| `search <topic>` | `s <topic>` | Semantic + keyword hybrid search through all entries |
| `mood` | `m` | Sentiment trend analysis over 14 days |
| `streak` | — | Your logging consistency and stats |
| `tags` | — | Most frequent themes across entries |
| `help` | `h` or `?` | Command reference |

---

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌─────────────────┐
│   iMessage   │────▶│  imessage-kit │────▶│  Command Router  │
│   (you text) │     │  (watcher)   │     │  (parse intent)  │
└─────────────┘     └──────────────┘     └────────┬────────┘
                                                   │
                    ┌──────────────────────────────┼──────────────┐
                    ▼                              ▼              ▼
             ┌─────────────┐              ┌──────────────┐ ┌──────────┐
             │   Log Entry  │              │   Reflect/   │ │  Streak/ │
             │              │              │   Week/Mood  │ │  Tags    │
             │ ┌───────────┐│              │              │ │  (local) │
             │ │ Groq LLM  ││              │ ┌──────────┐│ └──────────┘
             │ │ classify  ││              │ │ Groq LLM ││
             │ └───────────┘│              │ │ synthesize││
             │ ┌───────────┐│              │ └──────────┘│
             │ │  Gemini   ││              └──────────────┘
             │ │ embedding ││                     ▲
             │ └───────────┘│                     │
             └──────┬───────┘              ┌──────┴───────┐
                    │                      │   Retrieval   │
                    ▼                      │  (semantic +  │
             ┌─────────────┐               │   keyword)   │
             │    Neon     │◀──────────────┘              │
             │  Postgres   │
             │  (entries,  │
             │  embeddings)│
             └─────────────┘
```

---

## Demo (without iMessage)

Test the full pipeline without needing iMessage set up:

```bash
# Seed sample data
bun run seed

# Run interactive demo
bun run demo
```

---

## Project Structure

```
reflect-agent/
├── src/
│   ├── index.ts              # Entry point
│   ├── agent.ts              # Core agent orchestration
│   ├── commands/
│   │   ├── index.ts          # Command parser/router
│   │   ├── log.ts            # Journal entry logging
│   │   ├── reflect.ts        # Pattern & insight surfacing
│   │   ├── week.ts           # Weekly narrative summary
│   │   ├── search.ts         # Semantic + keyword search
│   │   ├── mood.ts           # Sentiment trend analysis
│   │   ├── streak.ts         # Logging consistency tracker
│   │   ├── tags.ts           # Theme frequency analysis
│   │   └── help.ts           # Command reference
│   ├── memory/
│   │   ├── store.ts          # Neon Postgres persistent storage
│   │   ├── embeddings.ts     # Gemini embedding client
│   │   └── retrieval.ts      # Hybrid search (semantic + keyword)
│   ├── llm/
│   │   ├── client.ts         # Groq LLM client (OpenAI-compatible)
│   │   └── prompts.ts        # System prompts for all chains
│   ├── utils/
│   │   ├── config.ts         # Environment config loader
│   │   ├── logger.ts         # Colored console logger
│   │   └── time.ts           # Date/time/streak utilities
│   └── types/
│       └── index.ts          # TypeScript type definitions
├── examples/
│   ├── demo.ts               # Test pipeline without iMessage
│   └── seed.ts               # Populate sample data
├── scripts/
│   └── migrate-sqlite-to-neon.ts  # One-time SQLite → Neon copy
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

---

## License

MIT

---

**Built by [Mukesh Vemulapalli](https://github.com/Mukku27) for the [Photon Residency](https://photon.codes) build challenge.**
