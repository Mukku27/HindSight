import { REFLECT_SYSTEM } from "../llm/prompts.js";
import type { TextModel } from "../llm/types.js";
import type { JournalStore } from "../memory/store.js";
import { relativeTime } from "../utils/time.js";

export async function handleReflect(
  sender: string,
  store: JournalStore,
  llm: TextModel,
): Promise<string> {
  const entries = await store.getRecent(sender, 15);

  if (entries.length === 0) {
    return "Nothing to reflect on yet. Text me some thoughts first and I'll find the patterns.";
  }

  if (entries.length < 3) {
    return "I need at least 3 entries to spot patterns. Keep logging and try again soon.";
  }

  const entriesText = entries
    .map(
      (entry) =>
        `[${relativeTime(entry.timestamp)} | ${entry.category} | ${entry.sentiment}] ${entry.text}`,
    )
    .join("\n");

  return llm.complete(REFLECT_SYSTEM, `Here are the recent journal entries:\n\n${entriesText}`, {
    temperature: 0.8,
    maxTokens: 400,
  });
}
