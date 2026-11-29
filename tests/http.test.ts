import { describe, expect, test } from "bun:test";
import { fetchWithRetry, shouldRetryStatus } from "../src/utils/http.js";

describe("fetchWithRetry", () => {
  test("retries gateway errors and then returns the last response", async () => {
    const statuses = [503, 503, 200];
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () =>
      new Response("body", { status: statuses[calls++] ?? 500 })) as unknown as typeof fetch;

    try {
      const response = await fetchWithRetry(
        "https://example.test/reflect",
        { method: "POST" },
        { attempts: 3, baseDelayMs: 0, sleep: async () => {} },
      );
      expect(response.status).toBe(200);
      expect(calls).toBe(3);
    } finally {
      globalThis.fetch = original;
    }
  });

  test("does not retry a client error", async () => {
    expect(shouldRetryStatus(400)).toBe(false);
    expect(shouldRetryStatus(429)).toBe(true);
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response("no", { status: 400 });
    }) as unknown as typeof fetch;

    try {
      const response = await fetchWithRetry(
        "https://example.test/reflect",
        {},
        { attempts: 3, baseDelayMs: 0 },
      );
      expect(response.status).toBe(400);
      expect(calls).toBe(1);
    } finally {
      globalThis.fetch = original;
    }
  });
});
