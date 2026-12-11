export interface Entry {
  id: string;
  sender: string;
  text: string;
  timestamp: number;
  date_str: string;
  category: EntryCategory;
  sentiment: Sentiment;
  tags: string[];
  embedding?: number[];
  embeddingModel?: string;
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
  sender: string;
  text: string;
  timestamp: number | string;
  date_str: string;
  category: string;
  sentiment: string;
  tags: string;
  embedding: string | null;
  embedding_model?: string | null;
}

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

export interface ClassificationResult {
  category: EntryCategory;
  sentiment: Sentiment;
  tags: string[];
}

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
