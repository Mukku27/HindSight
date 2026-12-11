import { SEARCH_SUMMARY_SYSTEM } from "../llm/prompts.js";
import type { TextModel } from "../llm/types.js";
import type { Retrieval } from "../memory/retrieval.js";
import { daysBetween, relativeTime } from "../utils/time.js";

export async function handleSearch(
  query: string,
  sender: string,
  retrieval: Retrieval,
  llm: TextModel,
): Promise<string> {
  if (!query || query.length < 2) {
    return 'Search what? Try "search productivity" or "search that idea about APIs".';
  }

  const results = await retrieval.hybridSearch(sender, query, 6);
  if (results.length === 0) {
    return `Nothing found for "${query}". Try different keywords or keep logging.`;
  }

  const entriesText = results
    .map((entry) => `[${relativeTime(entry.timestamp)} | ${entry.category}] ${entry.text}`)
    .join("\n");
  const timestamps = results.map((entry) => entry.timestamp);
  const oldest = Math.min(...timestamps);
  const newest = Math.max(...timestamps);
  const span = daysBetween(oldest, newest);

  return llm.complete(
    SEARCH_SUMMARY_SYSTEM,
    `Query: "${query}"\n${results.length} matching entries over ${span} days:\n\n${entriesText}`,
    { temperature: 0.6, maxTokens: 300 },
  );
}
