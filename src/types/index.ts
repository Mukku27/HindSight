// ─── Entry Types ───────────────────────────────────────────

export interface Entry {
  id: string;
  text: string;
  timestamp: number;
  date_str: string;
  category: EntryCategory;
  sentiment: Sentiment;
  tags: string[];
  embedding?: number[];
}

export type EntryCategory =
  | "thought"
  | "win"
  | "frustration"
  | "decision"
  | "idea"
  | "goal"
  | "learning"
  | "gratitude"
  | "question"
  | "general";

export type Sentiment = "positive" | "negative" | "neutral" | "mixed";

export interface EntryRow {
  id: string;
  text: string;
  timestamp: number | string;
  date_str: string;
  category: string;
  sentiment: string;
  tags: string;
  embedding: string | null;
}

// ─── Command Types ─────────────────────────────────────────

export type CommandName =
  | "reflect"
  | "week"
  | "search"
  | "mood"
  | "streak"
  | "tags"
  | "help"
  | "log";

export interface ParsedCommand {
  name: CommandName;
  args: string;
}

// ─── LLM Types ─────────────────────────────────────────────

export interface ClassificationResult {
  category: EntryCategory;
  sentiment: Sentiment;
  tags: string[];
}

export interface ReflectionResult {
  patterns: string;
  connections: string;
  insight: string;
}

// ─── Config Types ──────────────────────────────────────────

export interface ReflectConfig {
  groqApiKey: string;
  geminiApiKey: string;
  groqModel: string;
  embeddingModel: string;
  databaseUrl: string;
  debug: boolean;
  watcherPhone?: string;
  pollInterval: number;
  embeddingDimensions: number;
  nudgeEnabled: boolean;
  nudgeThresholdHours: number;
  nudgeCheckIntervalMs: number;
}
