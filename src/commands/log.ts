import type { Entry } from "../types/index.js";
import type { TextModel } from "../llm/types.js";
import { CLASSIFY_SYSTEM } from "../llm/prompts.js";
import { DEFAULT_CLASSIFICATION, sanitizeClassification } from "../llm/validate.js";
import type { Embedder } from "../memory/embeddings.js";
import type { JournalStore } from "../memory/store.js";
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
  sender: string,
  store: JournalStore,
  llm: TextModel,
  embedder: Embedder,
): Promise<string> {
  if (text.length < 3) {
    return "Too short to log. Text me a thought, win, idea, or anything on your mind.";
  }

  const classifyText = text.length > 2000 ? `${text.slice(0, 2000)}…` : text;
  const raw = await llm.completeJSON(CLASSIFY_SYSTEM, classifyText, DEFAULT_CLASSIFICATION);
  const classification = sanitizeClassification(raw);

  let embedding: number[] | undefined;
  try {
    embedding = await embedder.embed(classifyText);
  } catch (err) {
    log.warn(`Embedding failed, storing without a vector: ${err instanceof Error ? err.message : err}`);
  }

  const now = Date.now();
  const entry: Omit<Entry, "id"> = {
    sender,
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
  const count = await store.count(sender);
  const tagStr = saved.tags.slice(0, 3).join(", ");
  return `${emoji} Logged as ${saved.category}. Tags: ${tagStr}. (Entry #${count})`;
}
