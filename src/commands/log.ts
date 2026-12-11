import { CLASSIFY_SYSTEM } from "../llm/prompts.js";
import type { TextModel } from "../llm/types.js";
import { DEFAULT_CLASSIFICATION, sanitizeClassification } from "../llm/validate.js";
import type { Embedder } from "../memory/embeddings.js";
import type { Retrieval } from "../memory/retrieval.js";
import type { JournalStore } from "../memory/store.js";
import type { Entry } from "../types/index.js";
import { log } from "../utils/logger.js";
import { formatDate, relativeTime } from "../utils/time.js";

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
  retrieval: Retrieval,
): Promise<string> {
  if (text.length < 3) {
    return "Too short to log. Text me a thought, win, idea, or anything on your mind.";
  }

  const classifyText = text.length > 2000 ? `${text.slice(0, 2000)}…` : text;
  const [raw, embedding] = await Promise.all([
    llm.completeJSON(CLASSIFY_SYSTEM, classifyText, DEFAULT_CLASSIFICATION),
    embedder.embed(classifyText).catch((err) => {
      log.warn(
        `Embedding failed, storing without a vector: ${err instanceof Error ? err.message : err}`,
      );
      return undefined;
    }),
  ]);
  const classification = sanitizeClassification(raw);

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
    embeddingModel: embedding ? embedder.model : undefined,
  };

  const saved = await store.insert(entry);
  const emoji = CATEGORY_EMOJI[saved.category] ?? "📝";
  const count = await store.count(sender);
  const tagStr = saved.tags.slice(0, 3).join(", ");
  let reply = `${emoji} Logged as ${saved.category}. Tags: ${tagStr}. (Entry #${count})`;

  if (embedding) {
    try {
      const related = await retrieval.findRelated(sender, embedding, saved.id);
      if (related) {
        const snippet = related.text.replace(/\s+/g, " ").slice(0, 80);
        reply += `\nRelated to ${relativeTime(related.timestamp)}: ${snippet}`;
      }
    } catch (err) {
      log.warn(`Related-entry lookup failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  return reply;
}
