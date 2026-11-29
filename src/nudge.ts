import type { JournalStore, SenderActivity } from "./memory/store.js";
import type { Messenger } from "./messaging/types.js";
import { log } from "./utils/logger.js";
import { redactAddress } from "./utils/phone.js";

const NUDGE_MESSAGES = [
  "Haven't heard from you today. What's on your mind?",
  "Your journal is quiet. What's been happening?",
  "Checking in. A thought, a win, anything.",
  "It's been a while. What's on your mind today?",
];

export function shouldSendNudge(args: {
  now: number;
  lastSeenAt: number;
  lastNudgedAt: number | null;
  thresholdMs: number;
}): boolean {
  const quietFor = args.now - args.lastSeenAt;
  const sinceNudge =
    args.lastNudgedAt === null ? Number.POSITIVE_INFINITY : args.now - args.lastNudgedAt;
  return quietFor >= args.thresholdMs && sinceNudge >= args.thresholdMs;
}

export class NudgeScheduler {
  private lastSeen = new Map<string, number>();
  private lastNudged = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private nudgeThresholdMs: number;
  private debug: boolean;

  constructor(
    private store: JournalStore,
    nudgeThresholdHours = 24,
    debug = false,
    private persist = false,
  ) {
    this.nudgeThresholdMs = nudgeThresholdHours * 60 * 60 * 1000;
    this.debug = debug;
  }

  async recordActivity(sender: string, at = Date.now()): Promise<void> {
    this.lastSeen.set(sender, at);
    log.debug(`Nudge activity for ${redactAddress(sender)}`, this.debug);
    if (!this.persist) return;
    await this.store.saveActivity(sender, {
      lastSeen: at,
      lastNudged: this.lastNudged.get(sender) ?? null,
    });
  }

  /** Restore a sender from stored history. Does not invent silence. */
  async restore(sender: string): Promise<void> {
    const saved = await this.store.getActivity(sender);
    if (!saved) return;
    this.remember(sender, saved);
  }

  remember(sender: string, activity: SenderActivity): void {
    this.lastSeen.set(sender, activity.lastSeen);
    if (activity.lastNudged !== null) this.lastNudged.set(sender, activity.lastNudged);
  }

  start(messenger: Messenger, checkIntervalMs = 3_600_000): void {
    if (this.timer) return;

    this.timer = setInterval(() => {
      void this.checkAndNudge(messenger);
    }, checkIntervalMs);
    void this.checkAndNudge(messenger);

    log.info(
      `Nudge scheduler active — every ${Math.round(checkIntervalMs / 60_000)}m, threshold ${Math.round(this.nudgeThresholdMs / 3_600_000)}h`,
    );
  }

  async checkAndNudge(messenger: Messenger, now = Date.now()): Promise<void> {
    for (const [sender, lastSeenAt] of this.lastSeen.entries()) {
      const lastNudgedAt = this.lastNudged.get(sender) ?? null;
      if (
        !shouldSendNudge({
          now,
          lastSeenAt,
          lastNudgedAt,
          thresholdMs: this.nudgeThresholdMs,
        })
      ) {
        continue;
      }

      const msg =
        NUDGE_MESSAGES[Math.floor(Math.random() * NUDGE_MESSAGES.length)] ?? NUDGE_MESSAGES[0];
      try {
        await messenger.send(sender, msg ?? "What's on your mind?");
        this.lastNudged.set(sender, now);
        if (this.persist) {
          await this.store.saveActivity(sender, { lastSeen: lastSeenAt, lastNudged: now });
        }
        log.success(`Nudge sent to ${redactAddress(sender)}`);
      } catch (err) {
        log.error(
          `Failed to send nudge to ${redactAddress(sender)}: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    log.info("Nudge scheduler stopped");
  }
}
