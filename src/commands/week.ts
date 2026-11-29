import { WEEKLY_SYSTEM } from "../llm/prompts.js";
import type { TextModel } from "../llm/types.js";
import type { JournalStore } from "../memory/store.js";
import { daysAgo, relativeTime } from "../utils/time.js";

export async function handleWeek(
  sender: string,
  store: JournalStore,
  llm: TextModel,
): Promise<string> {
  const entries = await store.getSince(sender, daysAgo(7), 50);

  if (entries.length === 0) {
    return "No entries this week yet. Start logging and check back in a few days.";
  }

  const categoryCount = new Map<string, number>();
  const sentimentCount = new Map<string, number>();
  for (const entry of entries) {
    categoryCount.set(entry.category, (categoryCount.get(entry.category) ?? 0) + 1);
    sentimentCount.set(entry.sentiment, (sentimentCount.get(entry.sentiment) ?? 0) + 1);
  }

  const topCategory = [...categoryCount.entries()].sort((a, b) => b[1] - a[1])[0];
  const entriesText = entries
    .map((entry) => `[${relativeTime(entry.timestamp)} | ${entry.category}] ${entry.text}`)
    .join("\n");
  const sentiment = [...sentimentCount.entries()]
    .map(([name, count]) => `${name}:${count}`)
    .join(", ");

  const summary = await llm.complete(
    WEEKLY_SYSTEM,
    `${entries.length} entries this week. Most common type: ${topCategory?.[0] ?? "general"} (${topCategory?.[1] ?? 0}x).\nSentiment breakdown: ${sentiment}\n\nEntries:\n${entriesText}`,
    { temperature: 0.7, maxTokens: 300 },
  );

  return `Your week (${entries.length} entries):\n\n${summary}`;
}
