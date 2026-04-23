import { LLMClient } from "../llm/client.js";
import { MOOD_SYSTEM } from "../llm/prompts.js";
import { Store } from "../memory/store.js";
import { daysAgo, formatDate } from "../utils/time.js";

export async function handleMood(
  store: Store,
  llm: LLMClient
): Promise<string> {
  const twoWeeksAgo = daysAgo(14);
  const entries = await store.getSince(twoWeeksAgo, 50);

  if (entries.length < 3) {
    return "Need more entries to read your mood arc. Keep logging for a few days.";
  }

  const sentimentEmoji: Record<string, string> = {
    positive: "😊",
    negative: "😔",
    neutral: "😐",
    mixed: "🤔",
  };

  // build timeline
  const timeline = entries
    .reverse() // chronological
    .map(
      (e) =>
        `[${formatDate(e.timestamp)}] ${sentimentEmoji[e.sentiment]} ${e.sentiment} — ${e.text.slice(0, 60)}`
    )
    .join("\n");

  // count sentiments
  const counts = entries.reduce(
    (acc, e) => {
      acc[e.sentiment] = (acc[e.sentiment] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const countsStr = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${sentimentEmoji[k]} ${k}: ${v}`)
    .join(", ");

  const analysis = await llm.complete(
    MOOD_SYSTEM,
    `Sentiment distribution: ${countsStr}\n\nTimeline:\n${timeline}`,
    { temperature: 0.7, maxTokens: 300 }
  );

  return `Mood (last 14d, ${entries.length} entries):\n${countsStr}\n\n${analysis}`;
}
