import { LLMClient } from "../llm/client.js";
import { SEARCH_SUMMARY_SYSTEM } from "../llm/prompts.js";
import { Retrieval } from "../memory/retrieval.js";
import { relativeTime, daysBetween } from "../utils/time.js";

export async function handleSearch(
  query: string,
  retrieval: Retrieval,
  llm: LLMClient
): Promise<string> {
  if (!query || query.length < 2) {
    return 'Search what? Try "search productivity" or "search that idea about APIs".';
  }

  const results = await retrieval.hybridSearch(query, 6);

  if (results.length === 0) {
    return `Nothing found for "${query}". Try different keywords or keep logging.`;
  }

  // build context for LLM summary
  const entriesText = results
    .map(
      (e) =>
        `[${relativeTime(e.timestamp)} | ${e.category}] ${e.text}`
    )
    .join("\n");

  const oldest = results[results.length - 1].timestamp;
  const newest = results[0].timestamp;
  const span = daysBetween(oldest, newest);

  const summary = await llm.complete(
    SEARCH_SUMMARY_SYSTEM,
    `Query: "${query}"\n${results.length} matching entries over ${span} days:\n\n${entriesText}`,
    { temperature: 0.6, maxTokens: 300 }
  );

  return summary;
}
