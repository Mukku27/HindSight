import { handleHelp } from "./commands/help.js";
import { parseCommand } from "./commands/index.js";
import { handleLog } from "./commands/log.js";
import { handleMood } from "./commands/mood.js";
import { handleReflect } from "./commands/reflect.js";
import { handleSearch } from "./commands/search.js";
import { handleStreak } from "./commands/streak.js";
import { handleTags } from "./commands/tags.js";
import { handleWeek } from "./commands/week.js";
import { RateLimitError } from "./llm/client.js";
import type { TextModel } from "./llm/types.js";
import type { Embedder } from "./memory/embeddings.js";
import type { Retrieval } from "./memory/retrieval.js";
import type { JournalStore } from "./memory/store.js";
import { rememberId } from "./messaging/dedupe.js";
import { rejectReason } from "./messaging/policy.js";
import type { InboundMessage, Messenger } from "./messaging/types.js";
import { NudgeScheduler } from "./nudge.js";
import type { ReflectConfig } from "./types/index.js";
import { log } from "./utils/logger.js";
import { normalizeAddress, redactAddress } from "./utils/phone.js";
import { redactSecrets } from "./utils/redact.js";
import { clampReply } from "./utils/text.js";

export interface AgentDeps {
  config: ReflectConfig;
  store: JournalStore;
  llm: TextModel;
  embedder: Embedder;
  retrieval: Retrieval;
}

export class ReflectAgent {
  private store: JournalStore;
  private llm: TextModel;
  private embedder: Embedder;
  private retrieval: Retrieval;
  private config: ReflectConfig;
  private processedIds = new Set<string>();
  private nudger: NudgeScheduler;
  private shuttingDown = false;

  constructor(deps: AgentDeps) {
    this.config = deps.config;
    this.store = deps.store;
    this.llm = deps.llm;
    this.embedder = deps.embedder;
    this.retrieval = deps.retrieval;
    this.nudger = new NudgeScheduler(
      deps.store,
      deps.config.nudgeThresholdHours,
      deps.config.debug,
      deps.config.nudgeEnabled,
    );
  }

  async start(messenger: Messenger): Promise<void> {
    log.info("Starting HindSight");
    await this.store.init();
    log.info(describeRuntime(this.config));
    log.info(`Entries in the database: ${await this.store.count()}`);

    if (this.config.watcherPhone) {
      log.info(`Filtering to ${redactAddress(this.config.watcherPhone)}`);
    } else {
      log.warn("WATCHER_PHONE is unset. Every direct message to this Mac will be journaled.");
    }

    await messenger.start({
      onMessage: async (message) => {
        await this.dispatch(messenger, message);
      },
      onError: (error) => {
        log.error(`Watcher error: ${this.safeError(error)}`);
      },
    });

    log.success("HindSight is live. Watching for messages.");

    if (this.config.nudgeEnabled) {
      if (this.config.watcherPhone) {
        await this.nudger.restore(normalizeAddress(this.config.watcherPhone));
      }
      this.nudger.start(messenger, this.config.nudgeCheckIntervalMs);
    }

    const cleanup = async () => {
      if (this.shuttingDown) return;
      this.shuttingDown = true;
      log.info("Shutting down");
      this.nudger.stop();
      messenger.stop();
      await this.store.close();
      await messenger.close();
      log.success("Goodbye.");
      process.exit(0);
    };

    process.on("SIGINT", () => {
      void cleanup();
    });
    process.on("SIGTERM", () => {
      void cleanup();
    });

    await new Promise(() => {});
  }

  async handleInbound(message: InboundMessage): Promise<string | null> {
    if (!rememberId(this.processedIds, message.id)) return null;

    const rejected = rejectReason(message, this.config.watcherPhone);
    if (rejected) {
      log.debug(`Ignored ${message.id} (${rejected})`, this.config.debug);
      return null;
    }

    const text = message.text?.trim() ?? "";
    const command = parseCommand(text);
    const summary = command.name === "log" ? `log (${text.length} chars)` : command.name;
    log.incoming(redactAddress(message.sender), summary);
    log.debug(text.slice(0, 80), this.config.debug);

    const sender = normalizeAddress(message.sender);
    await this.nudger.recordActivity(sender);
    const reply = clampReply(await this.processText(text, sender));
    log.success(`Replied to ${redactAddress(message.sender)} (${reply.length} chars)`);
    return reply;
  }

  async processText(text: string, sender = "local"): Promise<string> {
    const command = parseCommand(text);

    switch (command.name) {
      case "log":
        return handleLog(command.args, sender, this.store, this.llm, this.embedder, this.retrieval);
      case "reflect":
        return handleReflect(sender, this.store, this.llm);
      case "week":
        return handleWeek(sender, this.store, this.llm);
      case "search":
        return handleSearch(command.args, sender, this.retrieval, this.llm);
      case "mood":
        return handleMood(sender, this.store, this.llm);
      case "streak":
        return handleStreak(sender, this.store);
      case "tags":
        return handleTags(sender, this.store);
      case "help":
        return handleHelp();
      default:
        return handleHelp();
    }
  }

  getStore(): JournalStore {
    return this.store;
  }

  private async dispatch(messenger: Messenger, message: InboundMessage): Promise<void> {
    try {
      const reply = await this.handleInbound(message);
      if (!reply) return;
      await messenger.send(message.sender, reply);
    } catch (err) {
      const note =
        err instanceof RateLimitError
          ? "I'm thinking too fast. Try again in a minute."
          : "Something went wrong processing that. Try again in a sec.";
      if (!(err instanceof RateLimitError)) {
        log.error(`Failed to process message ${message.id}: ${this.safeError(err)}`);
      } else {
        log.warn(`Rate limited while replying to ${redactAddress(message.sender)}`);
      }
      try {
        await messenger.send(message.sender, note);
      } catch {
        log.error(`Could not send the error reply to ${redactAddress(message.sender)}`);
      }
    }
  }

  private safeError(err: unknown): string {
    const message = err instanceof Error ? err.message : String(err);
    return redactSecrets(message, [
      this.config.databaseUrl,
      this.config.groqApiKey,
      this.config.geminiApiKey,
    ]);
  }
}

export function describeRuntime(config: ReflectConfig): string {
  const model = config.groqApiKey ? `Groq (${config.groqModel})` : "local heuristic";
  const embeddings = config.geminiApiKey ? `Gemini (${config.embeddingModel})` : "local hash";
  let database = "memory";
  if (config.databaseUrl) {
    try {
      database = `Neon (${new URL(config.databaseUrl).host})`;
    } catch {
      database = "Neon";
    }
  }
  return `Model: ${model}. Embeddings: ${embeddings}. Store: ${database}.`;
}
