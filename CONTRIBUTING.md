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
| `bun start` | Watch iMessage and reply. Requires keys and `DATABASE_URL`. |
| `bun run dev` | Same, restarting on file changes |
| `bun run chat` | REPL. Uses configured providers, or a local in-memory session |
| `bun run demo` | Scripted offline conversation |
| `bun run eval` | Offline classification and retrieval scores. No network |
| `bun run seed` | Insert sample entries into `DATABASE_URL` |
| `bun run migrate:sqlite` | Copy a legacy SQLite file into Neon |
| `bun test` | Unit tests. No network and no macOS |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run lint` | Biome |
| `bun run check` | Typecheck, lint, then tests |
| `bun run format` | Format source and apply Biome fixes |

`bun run seed` and `bun run demo -- --cloud` write to the configured database. Plain `bun run demo` and `bun run eval` do not. CI runs `bun run check`, `bun run eval`, and `bun run demo`.

User-facing copy calls the product HindSight. The reflection command stays `reflect`. Storage design is in [docs/architecture.md](docs/architecture.md). Eval floors and fixtures are in [evals/README.md](evals/README.md).

## Changes

- Command parsing lives in `src/commands/index.ts`. Storage goes through `JournalStore`. iMessage stays inside `src/messaging/imessage.ts`.
- Do not log full journal text, raw phone numbers, API keys, or connection strings.
- Do not commit `.env` or a Messages database.
- Match the existing TypeScript style: ES modules, strict types, semicolons, double quotes.

```bash
bun run check
```

## Pull requests

Describe the behavior change and how you checked it. If you touched a command, say what a text reply looks like before and after.
