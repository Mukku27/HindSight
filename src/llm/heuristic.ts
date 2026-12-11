import type { ClassificationResult, EntryCategory, Sentiment } from "../types/index.js";
import { sanitizeClassification } from "./validate.js";
import type { CompletionOptions, TextModel } from "./types.js";

const RULES: Array<{ category: EntryCategory; sentiment: Sentiment; phrases: string[] }> = [
  { category: "gratitude", sentiment: "positive", phrases: ["grateful", "thankful", "appreciate"] },
  {
    category: "frustration",
    sentiment: "negative",
    phrases: ["frustrated", "frustration", "annoyed", "stuck", "failing", "angry", "hate"],
  },
  {
    category: "win",
    sentiment: "positive",
    phrases: ["shipped", "launched", "finished", "proud", "completed", "won"],
  },
  {
    category: "decision",
    sentiment: "neutral",
    phrases: ["decided", "decision", "chose", "switching", "switch from"],
  },
  { category: "idea", sentiment: "positive", phrases: ["idea", "what if", "could we"] },
  { category: "goal", sentiment: "positive", phrases: ["goal", "i want to", "i will", "plan to"] },
  {
    category: "learning",
    sentiment: "positive",
    phrases: ["learned", "learnt", "realized", "understood"],
  },
  { category: "question", sentiment: "neutral", phrases: ["?", "how do", "why do", "should i"] },
  { category: "thought", sentiment: "neutral", phrases: ["thinking", "wonder", "i feel"] },
];

const STOP_WORDS = new Set([
  "the",
  "and",
  "that",
  "with",
  "this",
  "from",
  "have",
  "just",
  "about",
  "after",
  "before",
  "been",
  "were",
  "was",
  "for",
  "you",
  "your",
  "into",
  "than",
  "then",
  "they",
  "what",
  "when",
  "will",
  "want",
]);

export class HeuristicModel implements TextModel {
  async complete(
    _systemPrompt: string,
    userPrompt: string,
    _options?: CompletionOptions,
  ): Promise<string> {
    const lines = userPrompt
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("["));

    if (lines.length === 0) {
      return "I need a few journal entries before I can say something specific.";
    }

    const distribution = userPrompt.match(/Sentiment distribution: ([^\n]+)/)?.[1];
    if (distribution) {
      const lead = distribution.split(",")[0]?.trim();
      return lead
        ? `Over this window the balance is ${distribution}. The largest share is ${lead}.`
        : "There is not enough sentiment history to describe a trend.";
    }

    const categories = lines
      .map(categoryFromLine)
      .filter((category): category is string => Boolean(category));
    const top = majority(categories);
    const snippet = (lines[0] ?? "").replace(/^\[[^\]]*\]\s*/, "").slice(0, 90);
    const notes = lines.length === 1 ? "note" : "notes";
    if (!top) {
      return `These ${lines.length} ${notes} do not share one theme. Latest thread: ${snippet}`;
    }
    return `Across ${lines.length} ${notes}, ${top} shows up most. Latest thread: ${snippet}`;
  }

  async completeJSON<T>(
    _systemPrompt: string,
    userPrompt: string,
    fallback: T,
  ): Promise<T> {
    const classified = classifyText(userPrompt);
    if (isClassification(fallback)) return classified as T;
    return fallback;
  }
}

export function classifyText(text: string): ClassificationResult {
  const lowered = text.toLowerCase();
  const match = RULES.find((rule) => rule.phrases.some((phrase) => lowered.includes(phrase)));
  const tags = keywords(lowered);
  return sanitizeClassification({
    category: match?.category ?? "general",
    sentiment: match?.sentiment ?? "neutral",
    tags: tags.length > 0 ? tags : ["note"],
  });
}

function isClassification(value: unknown): boolean {
  return Boolean(
    value &&
      typeof value === "object" &&
      "category" in value &&
      "sentiment" in value &&
      "tags" in value,
  );
}

function keywords(text: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of text.split(/[^a-z0-9]+/)) {
    if (raw.length < 4 || STOP_WORDS.has(raw) || seen.has(raw)) continue;
    seen.add(raw);
    tags.push(raw);
    if (tags.length === 4) break;
  }
  return tags;
}

function categoryFromLine(line: string): string | undefined {
  const bracket = line.match(/^\[([^\]]+)\]/)?.[1];
  if (!bracket) return undefined;
  const parts = bracket.split("|").map((part) => part.trim());
  const candidate = parts[1];
  return candidate && /^[a-z]+$/.test(candidate) ? candidate : undefined;
}

function majority(values: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: string | undefined;
  let bestCount = 0;
  let tied = false;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
      tied = false;
    } else if (count === bestCount) {
      tied = true;
    }
  }
  if (!best || tied || bestCount < 2) return undefined;
  return best;
}
