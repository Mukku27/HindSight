import { Store } from "../memory/store.js";

export async function handleTags(store: Store): Promise<string> {
  const tagCounts = await store.getTagCounts();

  if (tagCounts.size === 0) {
    return "No tags yet. Start logging entries to build your tag cloud.";
  }

  const sorted = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);

  const lines = sorted
    .map(([tag, count]) => {
      const bar = "█".repeat(Math.min(count, 8));
      return `${tag} ${bar} ${count}`;
    })
    .join("\n");

  return `Your top themes:\n\n${lines}`;
}
