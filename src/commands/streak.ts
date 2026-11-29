import type { JournalStore } from "../memory/store.js";
import { localDay, streakDays } from "../utils/time.js";

export async function handleStreak(sender: string, store: JournalStore): Promise<string> {
  const timestamps = await store.getAllTimestamps(sender);
  const total = await store.count(sender);

  if (total === 0 || timestamps.length === 0) {
    return "No entries yet. Text me a thought to start your streak.";
  }

  const streak = streakDays(timestamps);
  const first = timestamps[0];
  const firstEntry = new Date(first ?? Date.now()).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const uniqueDays = new Set(timestamps.map((ts) => localDay(ts))).size;

  const streakEmoji =
    streak >= 30
      ? "🔥🔥🔥"
      : streak >= 14
        ? "🔥🔥"
        : streak >= 7
          ? "🔥"
          : streak >= 3
            ? "✨"
            : streak >= 1
              ? "👍"
              : "💤";

  const dayLabel = uniqueDays === 1 ? "day" : "days";
  return [
    `${streakEmoji} ${streak}-day streak`,
    `${total} total entries across ${uniqueDays} ${dayLabel}`,
    `Journaling since ${firstEntry}`,
  ].join("\n");
}
