import { MOOD_SYSTEM } from "../llm/prompts.js";
import type { TextModel } from "../llm/types.js";
import type { JournalStore } from "../memory/store.js";
import { daysAgo, formatDate } from "../utils/time.js";

const SENTIMENT_EMOJI: Record<string, string> = {
  positive: "😊",
  negative: "😔",
  neutral: "😐",
  mixed: "🤔",
};

export async function handleMood(
  sender: string,
  store: JournalStore,
  llm: TextModel,
): Promise<string> {
  const entries = await store.getSince(sender, daysAgo(14), 50);
  if (entries.length < 3) {
    return "Need more entries to read your mood arc. Keep logging for a few days.";
  }

  const timeline = [...entries]
    .reverse()
    .map((entry) => {
      const emoji = SENTIMENT_EMOJI[entry.sentiment] ?? "•";
      return `[${formatDate(entry.timestamp)}] ${emoji} ${entry.sentiment} — ${entry.text.slice(0, 60)}`;
    })
    .join("\n");

  const counts = entries.reduce<Record<string, number>>((acc, entry) => {
    acc[entry.sentiment] = (acc[entry.sentiment] ?? 0) + 1;
    return acc;
  }, {});

  const countsStr = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${SENTIMENT_EMOJI[name] ?? "•"} ${name}: ${count}`)
    .join(", ");

  const analysis = await llm.complete(
    MOOD_SYSTEM,
    `Sentiment distribution: ${countsStr}\n\nTimeline:\n${timeline}`,
    {
      temperature: 0.7,
      maxTokens: 300,
    },
  );

  return `Mood (last 14d, ${entries.length} entries):\n${countsStr}\n\n${analysis}`;
}
