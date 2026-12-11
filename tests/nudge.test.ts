import { describe, expect, test } from "bun:test";
import { shouldSendNudge, NudgeScheduler } from "../src/nudge.js";
import type { Messenger } from "../src/messaging/types.js";

describe("nudges", () => {
  test("waits out both silence and the last nudge", () => {
    const hour = 60 * 60 * 1000;
    expect(
      shouldSendNudge({ now: 48 * hour, lastSeenAt: 0, lastNudgedAt: null, thresholdMs: 24 * hour }),
    ).toBe(true);
    expect(
      shouldSendNudge({ now: 10 * hour, lastSeenAt: 0, lastNudgedAt: null, thresholdMs: 24 * hour }),
    ).toBe(false);
    expect(
      shouldSendNudge({ now: 30 * hour, lastSeenAt: 0, lastNudgedAt: 20 * hour, thresholdMs: 24 * hour }),
    ).toBe(false);
  });

  test("sends only after recorded activity goes quiet", async () => {
    const scheduler = new NudgeScheduler(24, false);
    const sent: string[] = [];
    const messenger = {
      async send(to: string, text: string) {
        sent.push(`${to}:${text}`);
      },
      async start() {},
      stop() {},
      async close() {},
    } satisfies Messenger;

    const now = Date.now();
    scheduler.recordActivity("alice", now - 25 * 60 * 60 * 1000);
    await scheduler.checkAndNudge(messenger, now);
    expect(sent).toHaveLength(1);
    await scheduler.checkAndNudge(messenger, now);
    expect(sent).toHaveLength(1);
  });
});
