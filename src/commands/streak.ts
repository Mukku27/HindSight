import { Store } from "../memory/store.js";
import { streakDays } from "../utils/time.js";

export async function handleStreak(store: Store): Promise<string> {
  const timestamps = await store.getAllTimestamps();
  const total = await store.count();

  if (total === 0) {
    return "No entries yet. Text me a thought to start your streak.";
  }

  const streak = streakDays(timestamps);
  const firstEntry = new Date(timestamps[0]).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  const uniqueDays = new Set(
    timestamps.map((t) => new Date(t).toISOString().slice(0, 10))
  ).size;

  const streakEmoji =
    streak >= 30 ? "🔥🔥🔥" :
    streak >= 14 ? "🔥🔥" :
    streak >= 7 ? "🔥" :
    streak >= 3 ? "✨" :
    streak >= 1 ? "👍" : "💤";

  return [
    `${streakEmoji} ${streak}-day streak`,
    `${total} total entries across ${uniqueDays} days`,
    `Journaling since ${firstEntry}`,
  ].join("\n");
}
