import type { EntryCategory, Sentiment } from "../src/types/index.js";
import type {
  GoldClassification,
  RetrievalEntryFixture,
  RetrievalFixture,
  RetrievalQueryFixture,
  RetrievalTrack,
} from "./types.js";

export function parseClassificationCases(raw: unknown): GoldClassification[] {
  if (!Array.isArray(raw)) throw new Error("Classification fixture must be an array.");
  const seen = new Set<string>();
  return raw.map((item, index) => {
    const row = objectAt(item, `classification row ${index}`);
    const id = requiredString(row.id, `classification row ${index} id`);
    if (seen.has(id)) throw new Error(`duplicate classification id ${id}`);
    seen.add(id);
    if (!isCategory(row.category)) throw new Error(`${id} has an unknown category`);
    if (!isSentiment(row.sentiment)) throw new Error(`${id} has an unknown sentiment`);
    return {
      id,
      text: requiredString(row.text, `${id} text`),
      category: row.category,
      sentiment: row.sentiment,
    };
  });
}

export function parseRetrievalFixture(raw: unknown): RetrievalFixture {
  const row = objectAt(raw, "retrieval fixture");
  if (!Array.isArray(row.entries)) throw new Error("Retrieval fixture needs entries.");
  if (!Array.isArray(row.queries)) throw new Error("Retrieval fixture needs queries.");

  const entries = row.entries.map((item, index) => parseEntry(item, index));
  const entryIds = new Set(entries.map((entry) => entry.id));
  const queries = row.queries.map((item, index) => parseQuery(item, index, entryIds));
  return { entries, queries };
}

function parseEntry(item: unknown, index: number): RetrievalEntryFixture {
  const row = objectAt(item, `retrieval entry ${index}`);
  const id = requiredString(row.id, `retrieval entry ${index} id`);
  if (!isCategory(row.category)) throw new Error(`${id} has an unknown category`);
  if (!isSentiment(row.sentiment)) throw new Error(`${id} has an unknown sentiment`);
  if (!Array.isArray(row.tags) || row.tags.some((tag) => typeof tag !== "string")) {
    throw new Error(`${id} tags must be strings`);
  }
  return {
    id,
    text: requiredString(row.text, `${id} text`),
    category: row.category,
    sentiment: row.sentiment,
    tags: row.tags,
  };
}

function parseQuery(item: unknown, index: number, entryIds: Set<string>): RetrievalQueryFixture {
  const row = objectAt(item, `retrieval query ${index}`);
  const id = requiredString(row.id, `retrieval query ${index} id`);
  if (!Array.isArray(row.relevant) || row.relevant.length === 0) {
    throw new Error(`${id} needs relevant ids`);
  }
  for (const relevantId of row.relevant) {
    if (typeof relevantId !== "string" || !entryIds.has(relevantId)) {
      throw new Error(`${id} references unknown entry ${String(relevantId)}`);
    }
  }
  return {
    id,
    query: requiredString(row.query, `${id} query`),
    relevant: row.relevant,
    track: parseTrack(row.track, id),
  };
}

function parseTrack(value: unknown, id: string): RetrievalTrack {
  if (value === "lexical" || value === "paraphrase") return value;
  throw new Error(`${id} has an unknown track`);
}

function objectAt(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function isCategory(value: unknown): value is EntryCategory {
  switch (value) {
    case "thought":
    case "win":
    case "frustration":
    case "decision":
    case "idea":
    case "goal":
    case "learning":
    case "gratitude":
    case "question":
    case "general":
      return true;
    default:
      return false;
  }
}

function isSentiment(value: unknown): value is Sentiment {
  switch (value) {
    case "positive":
    case "negative":
    case "neutral":
    case "mixed":
      return true;
    default:
      return false;
  }
}
