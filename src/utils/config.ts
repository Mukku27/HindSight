import type { ReflectConfig } from "../types/index.js";

export interface LoadOptions {
  /** Exit when Groq or Gemini keys are missing. Default true. */
  requireSecrets?: boolean;
  /** Exit when DATABASE_URL is missing. Default true. */
  requireDatabase?: boolean;
}

export function loadConfig(options: LoadOptions = {}): ReflectConfig {
  const requireSecrets = options.requireSecrets ?? true;
  const requireDatabase = options.requireDatabase ?? true;

  const groqApiKey = process.env.GROQ_API_KEY ?? "";
  const geminiApiKey = process.env.GEMINI_API_KEY ?? "";
  const databaseUrl = process.env.DATABASE_URL ?? "";

  if (requireSecrets && !groqApiKey) {
    console.error("GROQ_API_KEY is required. Create one at https://console.groq.com");
    process.exit(1);
  }

  if (requireSecrets && !geminiApiKey) {
    console.error("GEMINI_API_KEY is required. Create one at https://aistudio.google.com/apikey");
    process.exit(1);
  }

  if (requireDatabase && !databaseUrl) {
    console.error(
      "DATABASE_URL is required. Use the pooled Neon connection string from https://neon.tech",
    );
    process.exit(1);
  }

  const watcherPhone = process.env.WATCHER_PHONE?.trim() || undefined;

  return {
    groqApiKey,
    geminiApiKey,
    groqModel: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
    embeddingModel: process.env.EMBEDDING_MODEL?.trim() || "gemini-embedding-001",
    databaseUrl,
    debug: process.env.DEBUG === "true",
    watcherPhone,
    pollInterval: readInt("POLL_INTERVAL", 2000),
    embeddingDimensions: readInt("EMBEDDING_DIMS", 768),
    nudgeEnabled: process.env.NUDGE_ENABLED === "true",
    nudgeThresholdHours: readInt("NUDGE_THRESHOLD_HOURS", 24),
    nudgeCheckIntervalMs: readInt("NUDGE_CHECK_INTERVAL_MS", 3_600_000),
  };
}

function readInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value)) {
    console.error(`${name} must be an integer.`);
    process.exit(1);
  }
  return value;
}
