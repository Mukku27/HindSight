import { LLMClient } from "../llm/client.js";
import { WEEKLY_SYSTEM } from "../llm/prompts.js";
import { Store } from "../memory/store.js";
import { daysAgo, relativeTime } from "../utils/time.js";

export async function handleWeek(
  store: Store,
  llm: LLMClient
): Promise<string> {
  const weekAgo = daysAgo(7);
  const entries = await store.getSince(weekAgo, 50);

  if (entries.length === 0) {
    return "No entries this week yet. Start logging and check back in a few days.";
  }

  const categoryCount = new Map<string, number>();
  const sentimentCount = new Map<string, number>();

  for (const e of entries) {
    categoryCount.set(e.category, (categoryCount.get(e.category) ?? 0) + 1);
    sentimentCount.set(e.sentiment, (sentimentCount.get(e.sentiment) ?? 0) + 1);
  }

  const topCategory = [...categoryCount.entries()].sort((a, b) => b[1] - a[1])[0];
  const entriesText = entries
    .map(
      (e) =>
        `[${relativeTime(e.timestamp)} | ${e.category}] ${e.text}`
    )
    .join("\n");

  const summary = await llm.complete(
    WEEKLY_SYSTEM,
    `${entries.length} entries this week. Most common type: ${topCategory?.[0] ?? "general"} (${topCategory?.[1] ?? 0}x).\nSentiment breakdown: ${[...sentimentCount.entries()].map(([k, v]) => `${k}:${v}`).join(", ")}\n\nEntries:\n${entriesText}`,
    { temperature: 0.7, maxTokens: 300 }
  );

  return `Your week (${entries.length} entries):\n\n${summary}`;
}
