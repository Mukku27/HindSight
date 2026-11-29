import type { JournalStore } from "../memory/store.js";

export async function handleTags(sender: string, store: JournalStore): Promise<string> {
  const tagCounts = await store.getTagCounts(sender);
  if (tagCounts.size === 0) {
    return "No tags yet. Start logging entries to build your tag cloud.";
  }

  const lines = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([tag, count]) => `${tag} ${"█".repeat(Math.min(count, 8))} ${count}`)
    .join("\n");

  return `Your top themes:\n\n${lines}`;
}
