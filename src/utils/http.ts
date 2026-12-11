export interface RetryOptions {
  attempts?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
  maxRetryAfterMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const RETRY_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const DEFAULT_MAX_RETRY_AFTER_MS = 30_000;

export function shouldRetryStatus(status: number): boolean {
  return RETRY_STATUSES.has(status);
}

export function parseRetryAfterMs(header: string | null, now = Date.now()): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;

  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10) * 1000;
  }

  const targetMs = Date.parse(trimmed);
  if (Number.isNaN(targetMs)) return null;
  return Math.max(0, targetMs - now);
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: RetryOptions = {},
): Promise<Response> {
  const attempts = options.attempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 200;
  const maxRetryAfterMs = options.maxRetryAfterMs ?? DEFAULT_MAX_RETRY_AFTER_MS;
  const sleep = options.sleep ?? defaultSleep;
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt++) {
    const signal = buildAttemptSignal(init.signal, options.timeoutMs);
    const attemptInit: RequestInit = signal ? { ...init, signal } : init;

    let delayMs: number;
    try {
      const response = await fetch(url, attemptInit);
      const retry = shouldRetryStatus(response.status) && attempt < attempts - 1;
      if (!retry) return response;

      const retryAfter = parseRetryAfterMs(response.headers.get("retry-after"));
      delayMs =
        retryAfter !== null
          ? Math.min(retryAfter, maxRetryAfterMs)
          : backoffDelayMs(baseDelayMs, attempt);
      await response.body?.cancel().catch(() => {});
    } catch (err) {
      lastError = err;
      if (init.signal?.aborted || attempt === attempts - 1) throw err;
      delayMs = backoffDelayMs(baseDelayMs, attempt);
    }

    await sleep(delayMs);
  }

  throw lastError instanceof Error ? lastError : new Error("Request failed");
}

function buildAttemptSignal(
  callerSignal: AbortSignal | null | undefined,
  timeoutMs: number | undefined,
): AbortSignal | undefined {
  if (timeoutMs === undefined) return callerSignal ?? undefined;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  return callerSignal ? AbortSignal.any([callerSignal, timeoutSignal]) : timeoutSignal;
}

function backoffDelayMs(baseDelayMs: number, attempt: number): number {
  if (baseDelayMs <= 0) return 0;
  const exponential = baseDelayMs * 2 ** attempt;
  const jitter = Math.floor(Math.random() * Math.max(1, Math.floor(exponential * 0.25)));
  return exponential + jitter;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
