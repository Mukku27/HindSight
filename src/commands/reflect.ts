import { LLMClient } from "../llm/client.js";
import { REFLECT_SYSTEM } from "../llm/prompts.js";
import { Store } from "../memory/store.js";
import { relativeTime } from "../utils/time.js";

export async function handleReflect(
  store: Store,
  llm: LLMClient
): Promise<string> {
  const entries = await store.getRecent(15);

  if (entries.length === 0) {
    return "Nothing to reflect on yet. Text me some thoughts first and I'll find the patterns.";
  }

  if (entries.length < 3) {
    return "I need at least 3 entries to spot patterns. Keep logging and try again soon.";
  }

  const entriesText = entries
    .map(
      (e) =>
        `[${relativeTime(e.timestamp)} | ${e.category} | ${e.sentiment}] ${e.text}`
    )
    .join("\n");

  const reflection = await llm.complete(
    REFLECT_SYSTEM,
    `Here are the recent journal entries:\n\n${entriesText}`,
    { temperature: 0.8, maxTokens: 400 }
  );

  return reflection;
}
