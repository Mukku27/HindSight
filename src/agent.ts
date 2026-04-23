import { IMessageSDK, type Message } from "@photon-ai/imessage-kit";
import type { ReflectConfig } from "./types/index.js";
import { LLMClient, RateLimitError } from "./llm/client.js";
import { EmbeddingClient } from "./memory/embeddings.js";
import { Store } from "./memory/store.js";
import { Retrieval } from "./memory/retrieval.js";
import { NudgeScheduler } from "./nudge.js";
import { parseCommand } from "./commands/index.js";
import { handleLog } from "./commands/log.js";
import { handleReflect } from "./commands/reflect.js";
import { handleWeek } from "./commands/week.js";
import { handleSearch } from "./commands/search.js";
import { handleMood } from "./commands/mood.js";
import { handleStreak } from "./commands/streak.js";
import { handleTags } from "./commands/tags.js";
import { handleHelp } from "./commands/help.js";
import { log } from "./utils/logger.js";

export class ReflectAgent {
  private sdk: IMessageSDK;
  private store: Store;
  private llm: LLMClient;
  private embedder: EmbeddingClient;
  private retrieval: Retrieval;
  private config: ReflectConfig;
  private processedIds = new Set<string>();
  private nudger: NudgeScheduler;

  constructor(config: ReflectConfig) {
    this.config = config;

    this.sdk = new IMessageSDK({
      debug: config.debug,
      watcher: {
        pollInterval: config.pollInterval,
        excludeOwnMessages: true,
      },
    });

    this.store = new Store(config);
    this.llm = new LLMClient(config);
    this.embedder = new EmbeddingClient(config);
    this.nudger = new NudgeScheduler(config.nudgeThresholdHours, config.debug);
    this.retrieval = new Retrieval(this.store, this.embedder, config.debug);
  }

  async start() {
    log.info("Starting Reflect agent...");
    await this.store.init();
    log.info(`Database: Neon (${redactDatabaseHost(this.config.databaseUrl)})`);
    log.info(`LLM: Groq (${this.config.groqModel})`);
    log.info(`Embeddings: Gemini (${this.config.embeddingModel})`);
    const entryCount = await this.store.count();
    log.info(`Entries in DB: ${entryCount}`);

    if (this.config.watcherPhone) {
      log.info(`Filtering: only messages from ${this.config.watcherPhone}`);
    }

    await this.sdk.startWatching({
      onMessage: async (msg: Message) => {
        await this.handleMessage(msg);
      },
      onError: (error) => {
        log.error(`Watcher error: ${error.message}`);
      },
    });

    log.success("Reflect is live. Watching for messages...");

    // start proactive nudge scheduler if enabled
    if (this.config.nudgeEnabled) {
      if (this.config.watcherPhone) {
        this.nudger.registerSender(this.config.watcherPhone);
      }
      this.nudger.start(this.sdk, this.config.nudgeCheckIntervalMs);
    }

    // graceful shutdown
    const cleanup = async () => {
      log.info("Shutting down...");
      this.nudger.stop();
      this.sdk.stopWatching();
      await this.store.close();
      await this.sdk.close();
      log.success("Goodbye.");
      process.exit(0);
    };

    process.on("SIGINT", cleanup);
    process.on("SIGTERM", cleanup);

    // keep alive
    await new Promise(() => {});
  }

  private async handleMessage(msg: Message) {
    // deduplicate
    if (this.processedIds.has(msg.id)) return;
    this.processedIds.add(msg.id);

    // memory management
    if (this.processedIds.size > 500) {
      const ids = Array.from(this.processedIds);
      this.processedIds.clear();
      ids.slice(-250).forEach((id) => this.processedIds.add(id));
    }

    // skip empty, reactions, own messages
    if (!msg.text?.trim()) return;
    if (msg.isFromMe) return;
    if (msg.isReaction) return;

    // optional: filter to specific phone
    if (this.config.watcherPhone && msg.sender !== this.config.watcherPhone) {
      return;
    }

    const text = msg.text.trim();
    log.incoming(msg.sender, text);

    // record activity for nudge scheduler
    this.nudger.recordActivity(msg.sender);

    try {
      const reply = await this.processText(text);
      await this.sdk.send(msg.sender, reply);
      log.success(`Replied to ${msg.sender}: ${reply.slice(0, 60)}...`);
    } catch (err) {
      if (err instanceof RateLimitError) {
        log.warn(`Rate limited — notifying ${msg.sender}`);
        try {
          await this.sdk.send(
            msg.sender,
            "I'm thinking too fast. Try again in a minute."
          );
        } catch {
          // silent fail
        }
        return;
      }
      log.error(`Failed to process "${text.slice(0, 40)}": ${err}`);
      try {
        await this.sdk.send(
          msg.sender,
          "Something went wrong processing that. Try again in a sec."
        );
      } catch {
        // silent fail on error reply
      }
    }
  }

  async processText(text: string): Promise<string> {
    const command = parseCommand(text);

    switch (command.name) {
      case "log":
        return handleLog(command.args, this.store, this.llm, this.embedder);

      case "reflect":
        return handleReflect(this.store, this.llm);

      case "week":
        return handleWeek(this.store, this.llm);

      case "search":
        return handleSearch(command.args, this.retrieval, this.llm);

      case "mood":
        return handleMood(this.store, this.llm);

      case "streak":
        return handleStreak(this.store);

      case "tags":
        return handleTags(this.store);

      case "help":
        return handleHelp();

      default:
        return handleHelp();
    }
  }

  getStore(): Store {
    return this.store;
  }
}

function redactDatabaseHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "configured";
  }
}
