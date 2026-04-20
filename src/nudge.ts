import { IMessageSDK } from "@photon-ai/imessage-kit";
import { log } from "./utils/logger.js";

const NUDGE_MESSAGES = [
  "Haven't heard from you today. What's on your mind? 💭",
  "Your journal is quiet. What's been happening? 📝",
  "Just checking in — what's up? ✨",
  "A thought, a win, anything. I'm listening. 🤔",
  "It's been a while. What's on your mind today? 🙏",
];

export class NudgeScheduler {
  private lastSeen = new Map<string, number>();
  private lastNudged = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private nudgeThresholdMs: number;
  private debug: boolean;

  constructor(nudgeThresholdHours: number = 24, debug: boolean = false) {
    this.nudgeThresholdMs = nudgeThresholdHours * 60 * 60 * 1000;
    this.debug = debug;
  }

  /**
   * Record that a sender has been active right now.
   * Call this on every incoming message.
   */
  recordActivity(sender: string): void {
    this.lastSeen.set(sender, Date.now());
    log.debug(`Nudge: activity recorded for ${sender}`, this.debug);
  }

  /**
   * Pre-register a sender (e.g., from WATCHER_PHONE config) so they
   * can be nudged even before they send a message in the current session.
   * Sets lastSeen to threshold+1 so the next check will nudge them
   * if they haven't interacted since process start.
   */
  registerSender(sender: string): void {
    if (!this.lastSeen.has(sender)) {
      // Set to "just beyond threshold ago" so they get nudged on first check
      this.lastSeen.set(sender, Date.now() - this.nudgeThresholdMs - 1);
      log.debug(`Nudge: pre-registered sender ${sender}`, this.debug);
    }
  }

  /**
   * Start the periodic check. Fires every `checkIntervalMs` milliseconds.
   */
  start(sdk: IMessageSDK, checkIntervalMs: number = 3_600_000): void {
    if (this.timer) return; // already running

    this.timer = setInterval(async () => {
      await this.checkAndNudge(sdk);
    }, checkIntervalMs);

    log.info(
      `Nudge scheduler active — checking every ${Math.round(checkIntervalMs / 60_000)}m, threshold ${Math.round(this.nudgeThresholdMs / 3_600_000)}h`
    );
  }

  private async checkAndNudge(sdk: IMessageSDK): Promise<void> {
    const now = Date.now();

    for (const [sender, lastSeenAt] of this.lastSeen.entries()) {
      const sinceLastSeen = now - lastSeenAt;
      const lastNudgedAt = this.lastNudged.get(sender) ?? 0;
      const sinceLastNudge = now - lastNudgedAt;

      const shouldNudge =
        sinceLastSeen >= this.nudgeThresholdMs &&
        sinceLastNudge >= this.nudgeThresholdMs;

      log.debug(
        `Nudge check ${sender}: lastSeen=${Math.round(sinceLastSeen / 3_600_000)}h ago, shouldNudge=${shouldNudge}`,
        this.debug
      );

      if (shouldNudge) {
        const msg = NUDGE_MESSAGES[Math.floor(Math.random() * NUDGE_MESSAGES.length)];
        try {
          await sdk.send(sender, msg);
          this.lastNudged.set(sender, now);
          log.success(`Nudge sent to ${sender}: "${msg}"`);
        } catch (err) {
          log.error(`Failed to send nudge to ${sender}: ${err}`);
        }
      }
    }
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      log.info("Nudge scheduler stopped");
    }
  }
}
