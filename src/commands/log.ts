import type { ClassificationResult, Entry } from "../types/index.js";
import { LLMClient } from "../llm/client.js";
import { CLASSIFY_SYSTEM } from "../llm/prompts.js";
import { EmbeddingClient } from "../memory/embeddings.js";
import { Store } from "../memory/store.js";
import { formatDate } from "../utils/time.js";
import { log } from "../utils/logger.js";

const CATEGORY_EMOJI: Record<string, string> = {
  thought: "💭",
  win: "🏆",
  frustration: "😤",
  decision: "⚖️",
  idea: "💡",
  goal: "🎯",
  learning: "📚",
  gratitude: "🙏",
  question: "❓",
  general: "📝",
};

export async function handleLog(
  text: string,
  store: Store,
  llm: LLMClient,
  embedder: EmbeddingClient
): Promise<string> {
  // skip very short messages
  if (text.length < 3) {
    return 'Too short to log. Text me a thought, win, idea, or anything on your mind.';
  }

  // truncate very long messages for classification (store full text, classify excerpt)
  const classifyText = text.length > 2000 ? text.slice(0, 2000) + "…" : text;

  // classify the entry
  const classification = await llm.completeJSON<ClassificationResult>(
    CLASSIFY_SYSTEM,
    classifyText,
    { category: "general", sentiment: "neutral", tags: ["untagged"] }
  );

  // generate embedding (use same truncated text as classification)
  let embedding: number[] | undefined;
  try {
    embedding = await embedder.embed(classifyText);
  } catch (err) {
    log.warn(`Embedding failed, storing without vector: ${err}`);
  }

  const now = Date.now();
  const entry: Omit<Entry, "id"> = {
    text,
    timestamp: now,
    date_str: formatDate(now),
    category: classification.category,
    sentiment: classification.sentiment,
    tags: classification.tags,
    embedding,
  };

  const saved = await store.insert(entry);
  const emoji = CATEGORY_EMOJI[saved.category] ?? "📝";
  const count = await store.count();
  const tagStr = saved.tags.slice(0, 3).join(", ");

  return `${emoji} Logged as ${saved.category}. Tags: ${tagStr}. (Entry #${count})`;
}
