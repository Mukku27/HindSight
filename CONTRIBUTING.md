# Contributing

## Setup

```bash
bun install
cp .env.example .env
```

Fill in `GROQ_API_KEY`, `GEMINI_API_KEY`, and a Neon pooled `DATABASE_URL`. The watcher also needs macOS, a signed-in iMessage account, and Full Disk Access for your terminal.

## Scripts

| Command | What it does |
| --- | --- |
| `bun start` | Watch iMessage and reply |
| `bun run dev` | Same, restarting on file changes |
| `bun run seed` | Insert sample entries into `DATABASE_URL` |
| `bun run demo` | Run a scripted conversation through the command router |
| `bun run migrate:sqlite` | Copy a legacy SQLite file into Neon |

`seed` and `demo` write to the configured database.

## Changes

- Keep command handlers focused. Parsing lives in `src/commands/index.ts`. Storage lives in `src/memory/store.ts`.
- Do not log full journal text, phone numbers, API keys, or connection strings.
- Do not commit `.env` or a Messages database.
- Match the existing TypeScript style: ES modules, strict types, semicolons, double quotes.

## Pull requests

Describe the behavior change and how you checked it. If you touched a command, say what a text reply looks like before and after.
