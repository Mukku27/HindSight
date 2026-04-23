import type { ReflectConfig } from "../types/index.js";

export function loadConfig(): ReflectConfig {
  const groqApiKey = process.env.GROQ_API_KEY ?? "";
  const geminiApiKey = process.env.GEMINI_API_KEY ?? "";
  const databaseUrl = process.env.DATABASE_URL ?? "";

  if (!groqApiKey) {
    console.error("GROQ_API_KEY is required. Get one free at https://console.groq.com");
    process.exit(1);
  }

  if (!geminiApiKey) {
    console.error("GEMINI_API_KEY is required. Get one free at https://aistudio.google.com/apikey");
    process.exit(1);
  }

  if (!databaseUrl) {
    console.error(
      "DATABASE_URL is required. Create a free Neon project at https://neon.tech and use the pooled connection string."
    );
    process.exit(1);
  }

  const watcherPhone = process.env.WATCHER_PHONE;

  return {
    groqApiKey,
    geminiApiKey,
    groqModel: process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile",
    embeddingModel: process.env.EMBEDDING_MODEL ?? "gemini-embedding-001",
    databaseUrl,
    debug: process.env.DEBUG === "true",
    watcherPhone,
    pollInterval: parseInt(process.env.POLL_INTERVAL ?? "2000", 10),
    embeddingDimensions: parseInt(process.env.EMBEDDING_DIMS ?? "768", 10),
    nudgeEnabled: process.env.NUDGE_ENABLED === "true",
    nudgeThresholdHours: parseInt(process.env.NUDGE_THRESHOLD_HOURS ?? "24", 10),
    nudgeCheckIntervalMs: parseInt(process.env.NUDGE_CHECK_INTERVAL_MS ?? "3600000", 10),
  };
}
