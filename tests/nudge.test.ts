import { describe, expect, test } from "bun:test";
import { MemoryStore } from "../src/memory/memory-store.js";
import type { Messenger } from "../src/messaging/types.js";
import { NudgeScheduler, shouldSendNudge } from "../src/nudge.js";

const hour = 60 * 60 * 1000;

function messenger(sent: string[]): Messenger {
  return {
    async send(to: string, text: string) {
      sent.push(`${to}:${text}`);
    },
    async start() {},
    stop() {},
    async close() {},
  };
}

describe("nudges", () => {
  test("waits out both silence and the last nudge", () => {
    expect(
      shouldSendNudge({
        now: 48 * hour,
        lastSeenAt: 0,
        lastNudgedAt: null,
        thresholdMs: 24 * hour,
      }),
    ).toBe(true);
    expect(
      shouldSendNudge({
        now: 10 * hour,
        lastSeenAt: 0,
        lastNudgedAt: null,
        thresholdMs: 24 * hour,
      }),
    ).toBe(false);
    expect(
      shouldSendNudge({
        now: 30 * hour,
        lastSeenAt: 0,
        lastNudgedAt: 20 * hour,
        thresholdMs: 24 * hour,
      }),
    ).toBe(false);
  });

  test("sends only after recorded activity goes quiet", async () => {
    const store = new MemoryStore();
    await store.init();
    const scheduler = new NudgeScheduler(store, 24, false);
    const sent: string[] = [];
    const now = Date.now();
    await scheduler.recordActivity("alice", now - 25 * hour);
    await scheduler.checkAndNudge(messenger(sent), now);
    expect(sent).toHaveLength(1);
    await scheduler.checkAndNudge(messenger(sent), now);
    expect(sent).toHaveLength(1);
  });

  test("restores silence from the store after a restart", async () => {
    const store = new MemoryStore();
    await store.init();
    const first = new NudgeScheduler(store, 24, false, true);
    const seenAt = Date.now() - 30 * hour;
    await first.recordActivity("alice", seenAt);

    const restarted = new NudgeScheduler(store, 24, false, true);
    await restarted.restore("alice");
    const sent: string[] = [];
    await restarted.checkAndNudge(messenger(sent), Date.now());
    expect(sent).toHaveLength(1);

    const saved = await store.getActivity("alice");
    expect(saved?.lastSeen).toBe(seenAt);
    expect(saved?.lastNudged).not.toBeNull();
  });
});
