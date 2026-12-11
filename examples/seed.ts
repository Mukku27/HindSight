/**
 * Inserts sample entries for the local sender.
 * Run: bun run seed
 */

import { NeonStore } from "../src/memory/neon-store.js";
import type { EntryCategory, Sentiment } from "../src/types/index.js";
import { loadConfig } from "../src/utils/config.js";
import { daysAgo, formatDate } from "../src/utils/time.js";

const SAMPLE_ENTRIES: Array<{
  text: string;
  category: EntryCategory;
  sentiment: Sentiment;
  tags: string[];
  daysBack: number;
}> = [
  {
    text: "Shipped the onboarding flow redesign. Conversion is up 12%.",
    category: "win",
    sentiment: "positive",
    tags: ["shipping", "onboarding", "metrics"],
    daysBack: 6,
  },
  {
    text: "Can't stop thinking about building a personal CRM over iMessage.",
    category: "idea",
    sentiment: "positive",
    tags: ["idea", "imessage", "crm"],
    daysBack: 5,
  },
  {
    text: "The database migration took 4 hours longer than expected. Should have tested on staging first.",
    category: "frustration",
    sentiment: "negative",
    tags: ["database", "migration", "planning"],
    daysBack: 5,
  },
  {
    text: "Decided to use Bun instead of Node for the new project. Speed matters.",
    category: "decision",
    sentiment: "neutral",
    tags: ["bun", "tooling", "performance"],
    daysBack: 4,
  },
  {
    text: "Really grateful for the feedback from the code review today. Made the PR much better.",
    category: "gratitude",
    sentiment: "positive",
    tags: ["code-review", "team", "feedback"],
    daysBack: 4,
  },
  {
    text: "How do I make the agent feel more human without being uncanny?",
    category: "question",
    sentiment: "neutral",
    tags: ["ai", "ux", "design"],
    daysBack: 3,
  },
  {
    text: "Learned that cosine similarity works surprisingly well with 768 dimensions.",
    category: "learning",
    sentiment: "positive",
    tags: ["embeddings", "ml", "optimization"],
    daysBack: 3,
  },
  {
    text: "Goal: journal every day this week, even if it is a single sentence.",
    category: "goal",
    sentiment: "positive",
    tags: ["habit", "journaling", "consistency"],
    daysBack: 2,
  },
  {
    text: "Stayed up until 3am debugging a race condition. Not sustainable.",
    category: "frustration",
    sentiment: "negative",
    tags: ["debugging", "health", "late-night"],
    daysBack: 2,
  },
  {
    text: "The agent correctly classified 8 out of 8 test entries on the first try.",
    category: "win",
    sentiment: "positive",
    tags: ["testing", "accuracy", "shipping"],
    daysBack: 1,
  },
  {
    text: "What if HindSight could notice a rough week before I do?",
    category: "idea",
    sentiment: "positive",
    tags: ["idea", "health", "ai"],
    daysBack: 1,
  },
  {
    text: "The README is the first thing someone reads. It should stand on its own.",
    category: "thought",
    sentiment: "neutral",
    tags: ["docs", "writing", "priority"],
    daysBack: 0,
  },
];

async function seed() {
  const config = loadConfig({ requireSecrets: false, requireDatabase: true });
  const store = new NeonStore(config);
  await store.init();

  console.log("Seeding journal for sender 'local'...\n");
  for (const entry of SAMPLE_ENTRIES) {
    const timestamp = daysAgo(entry.daysBack) + Math.floor(Math.random() * 3_600_000);
    await store.insert({
      sender: "local",
      text: entry.text,
      timestamp,
      date_str: formatDate(timestamp),
      category: entry.category,
      sentiment: entry.sentiment,
      tags: entry.tags,
    });
    console.log(`  [${entry.category}] ${entry.text.slice(0, 60)}`);
  }

  const total = await store.count("local");
  console.log(`\nInserted ${SAMPLE_ENTRIES.length} entries. This sender now has ${total}.`);
  await store.close();
}

seed().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
