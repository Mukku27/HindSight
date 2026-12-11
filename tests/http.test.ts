import { describe, expect, test } from "bun:test";
import { fetchWithRetry, parseRetryAfterMs, shouldRetryStatus } from "../src/utils/http.js";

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

  test("creates a fresh timeout signal per attempt so retries after a timeout succeed", async () => {
    const original = globalThis.fetch;
    const signals: Array<AbortSignal | null | undefined> = [];
    let calls = 0;

    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      calls += 1;
      signals.push(init?.signal);
      if (calls === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason ?? new Error("aborted"));
          });
        });
      }
      expect(init?.signal?.aborted).toBe(false);
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    try {
      const response = await fetchWithRetry(
        "https://example.test/reflect",
        { method: "POST" },
        { attempts: 2, timeoutMs: 25, baseDelayMs: 0, sleep: async () => {} },
      );
      expect(response.status).toBe(200);
      expect(calls).toBe(2);
      expect(signals[0]).not.toBe(signals[1]);
      expect(signals[0]?.aborted).toBe(true);
      expect(signals[1]?.aborted).toBe(false);
    } finally {
      globalThis.fetch = original;
    }
  });

  test("honors Retry-After headers and caps the wait", async () => {
    const now = Date.UTC(2026, 0, 1, 0, 0, 0);
    expect(parseRetryAfterMs("5", now)).toBe(5000);
    expect(parseRetryAfterMs(new Date(now + 12_000).toUTCString(), now)).toBe(12_000);
    expect(parseRetryAfterMs("invalid", now)).toBeNull();

    const original = globalThis.fetch;
    const slept: number[] = [];
    let calls = 0;

    globalThis.fetch = (async () => {
      calls += 1;
      if (calls === 1) {
        return new Response("slow down", { status: 429, headers: { "Retry-After": "120" } });
      }
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    try {
      const response = await fetchWithRetry(
        "https://example.test/reflect",
        {},
        {
          attempts: 2,
          baseDelayMs: 100,
          maxRetryAfterMs: 5000,
          sleep: async (ms) => {
            slept.push(ms);
          },
        },
      );
      expect(response.status).toBe(200);
      expect(slept).toEqual([5000]);
    } finally {
      globalThis.fetch = original;
    }
  });
});
