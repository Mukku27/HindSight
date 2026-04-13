# Reflect — Development Plan

## One-liner
A journal that texts you back with insights.

---

## Free Tier API Stack

| Service | What it does | Free Tier Details | Signup |
|---------|-------------|-------------------|--------|
| **Groq** | LLM inference (classification, reflection, summaries) | 30 RPM, 14,400 RPD, all models, no credit card, no expiry | [console.groq.com](https://console.groq.com) |
| **Google Gemini** | Text embeddings for semantic search | gemini-embedding-001, free tier with ~1,500 RPD, no credit card | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| **SQLite (bun:sqlite)** | Persistent storage for entries + embeddings | Unlimited, local, zero dependencies on Bun | Built into Bun |
| **Photon imessage-kit** | iMessage read/send/watch SDK | Open source, MIT license | [npm: @photon-ai/imessage-kit](https://www.npmjs.com/package/@photon-ai/imessage-kit) |
| **Bun** | Runtime | Open source, fast, built-in SQLite + TypeScript | [bun.sh](https://bun.sh) |

**Total monthly cost: $0.00**

Why these choices:
- Groq's Llama 3.3 70B is GPT-4-class quality at zero cost. The OpenAI-compatible API means you can swap to any provider later with a one-line change.
- Gemini's embedding model supports MRL (Matryoshka Representation Learning) so you can scale dimensions from 3072 down to 768 without losing much quality. 768 dimensions keeps SQLite storage lean.
- Bun's native `bun:sqlite` eliminates the `better-sqlite3` native dependency entirely. Zero npm dependencies beyond imessage-kit.

---

## Phase 1: Foundation (Day 1, ~2 hours)

**Goal**: Get a working echo bot that reads and replies to iMessages.

### Steps

1. **Scaffold the project**
   ```bash
   mkdir reflect-agent && cd reflect-agent
   bun init
   bun add @photon-ai/imessage-kit
   ```

2. **Grant Full Disk Access**
   - System Settings → Privacy & Security → Full Disk Access
   - Add your terminal app (Terminal, Warp, iTerm2, Cursor, VS Code)
   - This is required for imessage-kit to read ~/Library/Messages/chat.db

3. **Build minimal watcher**
   - Create `src/index.ts` with IMessageSDK initialization
   - Configure `startWatching()` with `onNewMessage` callback
   - Echo back received messages to verify the pipeline works
   - Add deduplication via `processedIds` Set (critical — imessage-kit can fire duplicate events)
   - Add graceful shutdown on SIGINT/SIGTERM

4. **Test manually**
   - Run `bun run src/index.ts`
   - Text your Mac's iMessage number from another device
   - Verify echo reply arrives

### Deliverable
A bot that receives an iMessage and replies with the same text. The entire iMessage pipeline is validated.

### Key imessage-kit patterns to use
```typescript
const sdk = new IMessageSDK({
  watcher: { pollInterval: 2000, excludeOwnMessages: true }
});

await sdk.startWatching({
  onNewMessage: async (msg) => {
    if (processedIds.has(msg.id)) return;
    processedIds.add(msg.id);
    await sdk.send(msg.sender, `Echo: ${msg.text}`);
  }
});
```

---

## Phase 2: Storage Layer (Day 1, ~2 hours)

**Goal**: Persist journal entries in SQLite with classification metadata.

### Steps

1. **Design the schema**
   ```sql
   CREATE TABLE entries (
     id TEXT PRIMARY KEY,          -- 8-char UUID prefix
     text TEXT NOT NULL,           -- raw journal entry
     timestamp INTEGER NOT NULL,   -- unix ms
     date_str TEXT NOT NULL,       -- human-readable date
     category TEXT NOT NULL,       -- thought/win/frustration/decision/...
     sentiment TEXT NOT NULL,      -- positive/negative/neutral/mixed
     tags TEXT NOT NULL,           -- JSON array of keyword tags
     embedding TEXT                -- JSON array of float32 (nullable)
   );
   ```

2. **Build the Store class**
   - Constructor opens DB with WAL mode (faster concurrent reads)
   - Auto-migrate on first run (CREATE TABLE IF NOT EXISTS)
   - Insert method generates 8-char UUID, accepts typed Entry
   - Query methods: getRecent, getSince, getByCategory, searchText, getAllWithEmbeddings
   - Utility methods: count, getAllTimestamps, getTagCounts

3. **Build the command router**
   - Parse incoming text into ParsedCommand { name, args }
   - Map shortcuts (r → reflect, s → search, w → week)
   - Default: anything that's not a command is a journal log entry

4. **Wire log command**
   - For now, log entries with category="general", sentiment="neutral", tags=[]
   - Reply with confirmation: "📝 Logged. (Entry #N)"

### Deliverable
Text anything → gets stored in SQLite → confirmation reply. You can verify with `sqlite3 data/reflect.db "SELECT * FROM entries"`.

---

## Phase 3: Intelligence — Classification (Day 2, ~2 hours)

**Goal**: Auto-classify every entry using Groq LLM.

### Steps

1. **Build the Groq LLM client**
   - OpenAI-compatible endpoint: `https://api.groq.com/openai/v1/chat/completions`
   - Two methods: `complete()` for freeform text, `completeJSON<T>()` for structured output
   - completeJSON strips markdown fences, parses JSON, falls back to default on error
   - Include retry-friendly error messages (Groq returns 429 with clear rate limit info)

2. **Write the classification prompt**
   - System prompt defines 10 categories (thought, win, frustration, decision, idea, goal, learning, gratitude, question, general)
   - System prompt defines 4 sentiments (positive, negative, neutral, mixed)
   - Instructs model to return 1-4 lowercase tags capturing key themes
   - Temperature: 0.3 (low variance for classification)

3. **Update the log command**
   - Call `llm.completeJSON()` with the entry text
   - Store the classification result alongside the entry
   - Reply with category emoji + tags: "🏆 Logged as win. Tags: shipping, auth. (Entry #42)"

4. **Test with varied inputs**
   - "shipped the new feature" → win
   - "frustrated with the CI pipeline" → frustration
   - "what if we tried websockets?" → idea
   - Verify Groq responds within ~500ms (it's extremely fast)

### Deliverable
Every journal entry is auto-classified with category, sentiment, and tags. The reply includes the classification.

### Category emoji map
```
thought: 💭  win: 🏆  frustration: 😤  decision: ⚖️
idea: 💡  goal: 🎯  learning: 📚  gratitude: 🙏
question: ❓  general: 📝
```

---

## Phase 4: Intelligence — Embeddings & Search (Day 2, ~2 hours)

**Goal**: Generate vector embeddings and enable semantic search.

### Steps

1. **Build the Gemini embedding client**
   - Endpoint: `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent`
   - Request body needs `content.parts[{text}]` and `outputDimensionality: 768`
   - Response returns `embedding.values` (float array)
   - Add batch method with 100ms delay between calls (respect rate limits)

2. **Implement cosine similarity**
   - Pure function, no dependencies
   - Takes two float arrays, returns -1 to 1 similarity score
   - Filter threshold: 0.3 (below this, results aren't relevant)

3. **Build the Retrieval module**
   - `semanticSearch(query, topK)`: embed the query → compare against all stored embeddings → return top K
   - `hybridSearch(query, topK)`: combine semantic search + SQLite LIKE text search → deduplicate → return
   - Hybrid search gives better recall: semantic catches paraphrases, text catches exact matches

4. **Update log command to generate embeddings**
   - After classification, embed the entry text via Gemini
   - Store the embedding JSON alongside the entry
   - Wrap in try/catch: if embedding fails, store without it (graceful degradation)

5. **Build the search command**
   - Parse query from args: "search productivity" → query="productivity"
   - Call hybridSearch to find matching entries
   - Pass results to LLM for a synthesized summary
   - Reply with the summary (under 280 chars, fits in a text)

### Deliverable
"search burnout" returns a natural-language synthesis of all entries related to burnout, even if the word "burnout" wasn't used (semantic matching catches "tired", "3am", "not sustainable").

---

## Phase 5: Reflection & Insights (Day 3, ~2 hours)

**Goal**: The core feature — text "reflect" and get back patterns, connections, and an actionable insight.

### Steps

1. **Build the reflect command**
   - Pull the 15 most recent entries
   - Format as a timeline: `[2h ago | win | positive] shipped the auth flow...`
   - Send to Groq with the REFLECT_SYSTEM prompt
   - Prompt asks for: one pattern, one unexpected connection, one actionable nudge
   - Temperature: 0.8 (slightly creative, but grounded in actual entries)
   - Max 300 chars (must fit in a single text message)

2. **Build the week command**
   - Pull entries from the last 7 days
   - Compute category distribution and sentiment breakdown
   - Send to Groq with WEEKLY_SYSTEM prompt
   - Returns a 2-3 sentence narrative of the week
   - Prepend with entry count: "Your week (12 entries):"

3. **Build the mood command**
   - Pull entries from the last 14 days
   - Build a chronological sentiment timeline with emoji
   - Compute sentiment distribution counts
   - Send to Groq with MOOD_SYSTEM prompt
   - Reply includes distribution + narrative analysis

### Deliverable
Three LLM-powered commands that give genuinely useful insights. The reflect command is the hero feature. It should feel like texting a thoughtful friend who's been paying attention.

### Prompt engineering principles
- Every prompt has a hard character limit (300 chars for reflect, 280 for week, 250 for mood). This forces conciseness and makes replies feel native to texting.
- Prompts reference actual entry content. Generic advice like "stay consistent" gets filtered by the prompt instructions.
- Temperature is tuned per command: 0.3 for classification (precision), 0.7 for summaries (natural), 0.8 for reflection (creative connections).

---

## Phase 6: Streak & Stats (Day 3, ~1 hour)

**Goal**: Add local-only stats commands that need no API calls.

### Steps

1. **Build the streak command**
   - Pull all timestamps from DB
   - Compute unique logging days
   - Calculate consecutive-day streak from today backward
   - Return streak count, total entries, total days, start date
   - Emoji tiers: 💤 (0) → 👍 (1-2) → ✨ (3-6) → 🔥 (7-13) → 🔥🔥 (14-29) → 🔥🔥🔥 (30+)

2. **Build the tags command**
   - Pull tag counts from recent 200 entries
   - Sort by frequency, take top 12
   - Render as a simple bar chart using block characters
   - Example: `shipping ████ 4`

3. **Build the help command**
   - List all commands with one-line descriptions
   - Include shortcuts (r, w, s, m)

### Deliverable
Fast, zero-API-call commands for stats and reference. These make the agent feel complete and polished.

---

## Phase 7: Polish & Ship (Day 3-4, ~3 hours)

**Goal**: Error handling, edge cases, demo scripts, README.

### Steps

1. **Error handling**
   - Wrap every command handler in try/catch
   - On LLM failure: reply with a friendly error, don't crash
   - On embedding failure: store entry without embedding (graceful degradation)
   - On iMessage send failure: log error, continue watching
   - Rate limit handling: if Groq returns 429, reply "I'm thinking too fast. Try again in a minute."

2. **Edge cases**
   - Very short messages (< 3 chars): prompt user to write more
   - Very long messages (> 2000 chars): truncate for classification, store full text
   - Empty reflect/week (not enough entries): return helpful "need more entries" message
   - Rapid-fire messages: deduplication handles this via processedIds Set
   - Memory management: cap processedIds Set at 500, evict oldest

3. **Create demo script**
   - `examples/demo.ts` tests the full pipeline without iMessage
   - Feeds 7 sample entries + all commands through processText()
   - Verifies classification, search, reflection all work
   - Useful for testing on non-Mac or without iMessage configured

4. **Create seed script**
   - `examples/seed.ts` populates DB with 12 realistic entries spread over 7 days
   - Covers all categories and sentiments
   - Makes demo and reflect commands produce interesting output immediately

5. **README**
   - Lead with the one-liner and a conversation example
   - Stack table with free tier details
   - Setup instructions (3 steps: clone, configure, run)
   - Command reference table
   - Architecture diagram (ASCII)
   - Project structure tree

6. **Final testing checklist**
   - [ ] `bun run seed` populates data
   - [ ] `bun run demo` runs full pipeline without errors
   - [ ] `bun start` launches watcher
   - [ ] Texting a thought → logs with classification
   - [ ] `reflect` → returns patterns from entries
   - [ ] `week` → returns weekly summary
   - [ ] `search <topic>` → returns semantic search results
   - [ ] `mood` → returns sentiment analysis
   - [ ] `streak` → returns streak stats
   - [ ] `tags` → returns tag frequency chart
   - [ ] `help` → returns command list
   - [ ] Error recovery: kill Groq key → agent still runs, replies with error message

---

## Future (Post-Submission Ideas)

These are stretch features that demonstrate depth of thinking but don't need to ship for the application:

- **Proactive nudges**: If you haven't logged in 24h, Reflect texts you first: "Haven't heard from you today. What's on your mind?"
- **Burnout detection**: Track sentiment trends + late-night logging patterns. Alert early.
- **Thread memory**: When you log something similar to a past entry, Reflect mentions the connection immediately: "You said something similar 5 days ago..."
- **Export**: Text "export" to get a markdown file of all entries sent as an iMessage attachment.
- **Multi-user**: Use the imessage-kit plugin system to isolate entries per phone number, supporting multiple journalers.
- **Voice notes**: Use Groq's Whisper endpoint (also free tier) to transcribe voice message attachments and log them.

---

## Timeline Summary

| Phase | What | Time | API Calls |
|-------|------|------|-----------|
| 1. Foundation | Echo bot, iMessage pipeline | 2h | None |
| 2. Storage | SQLite, command router, basic logging | 2h | None |
| 3. Classification | Groq LLM auto-categorization | 2h | Groq |
| 4. Search | Gemini embeddings, hybrid retrieval | 2h | Gemini + Groq |
| 5. Reflection | reflect/week/mood commands | 2h | Groq |
| 6. Stats | streak/tags/help (local only) | 1h | None |
| 7. Polish | Error handling, demo, README | 3h | None |

**Total: ~14 hours across 3-4 days**

---

## Key Design Decisions

**Why Groq over OpenAI/Anthropic?**
Zero cost, no credit card, fastest inference available (300+ tokens/sec on LPU), and the OpenAI-compatible API means swapping providers is a one-line change.

**Why Gemini embeddings over local models?**
Local embedding models (via transformers.js or ONNX) add 200MB+ to the project and slow down on CPU. Gemini's free tier handles our volume easily and the 768-dimension MRL output is quality-competitive with larger models.

**Why SQLite over a vector database?**
For a personal journal with <10K entries, brute-force cosine similarity over 768-dim vectors is fast enough (< 50ms for 10K entries). Adding Chroma or Qdrant would triple the project complexity for zero practical benefit at this scale.

**Why hybrid search (semantic + keyword)?**
Pure semantic search misses exact matches. Pure keyword search misses paraphrases. Combining both with deduplication gives the best recall. The semantic results are weighted first (higher quality), then keyword results fill gaps.

**Why 300-char reply limit?**
iMessage renders long messages poorly. Keeping replies under 300 chars makes them feel native to the medium. It also forces the LLM to be concise, which produces better insights. This is a conversation, not a report.
