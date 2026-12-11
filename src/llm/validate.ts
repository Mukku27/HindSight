import type { ClassificationResult, EntryCategory, Sentiment } from "../types/index.js";

const CATEGORIES = new Set<EntryCategory>([
  "thought",
  "win",
  "frustration",
  "decision",
  "idea",
  "goal",
  "learning",
  "gratitude",
  "question",
  "general",
]);

const SENTIMENTS = new Set<Sentiment>(["positive", "negative", "neutral", "mixed"]);

export const DEFAULT_CLASSIFICATION: ClassificationResult = {
  category: "general",
  sentiment: "neutral",
  tags: ["untagged"],
};

export function normalizeTag(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export function sanitizeClassification(raw: unknown): ClassificationResult {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_CLASSIFICATION, tags: ["untagged"] };

  const record = raw as Record<string, unknown>;
  const category = CATEGORIES.has(record.category as EntryCategory)
    ? (record.category as EntryCategory)
    : "general";
  const sentiment = SENTIMENTS.has(record.sentiment as Sentiment)
    ? (record.sentiment as Sentiment)
    : "neutral";

  const tags = Array.isArray(record.tags)
    ? record.tags
        .filter((tag): tag is string => typeof tag === "string")
        .map(normalizeTag)
        .filter((tag) => tag.length > 0)
        .slice(0, 4)
    : [];

  return {
    category,
    sentiment,
    tags: tags.length > 0 ? tags : ["untagged"],
  };
}
