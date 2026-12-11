import type { ReflectConfig } from "../types/index.js";
import { fetchWithRetry } from "../utils/http.js";
import { log } from "../utils/logger.js";
import type { CompletionOptions, TextModel } from "./types.js";

export class RateLimitError extends Error {
  constructor() {
    super("Rate limited by Groq. Too many requests.");
    this.name = "RateLimitError";
  }
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface GroqResponse {
  choices?: Array<{
    message?: { content?: string };
  }>;
}

export function groqChatRequest(
  apiKey: string,
  body: unknown,
): { url: string; headers: Record<string, string>; body: string } {
  return {
    url: "https://api.groq.com/openai/v1/chat/completions",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  };
}

export class LLMClient implements TextModel {
  private apiKey: string;
  private model: string;
  private debug: boolean;

  constructor(config: ReflectConfig) {
    this.apiKey = config.groqApiKey;
    this.model = config.groqModel;
    this.debug = config.debug;
  }

  async complete(
    systemPrompt: string,
    userPrompt: string,
    options?: CompletionOptions,
  ): Promise<string> {
    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];

    const request = groqChatRequest(this.apiKey, {
      model: this.model,
      messages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.maxTokens ?? 1024,
    });

    log.debug(`LLM request: ${userPrompt.slice(0, 80)}`, this.debug);

    const res = await fetchWithRetry(
      request.url,
      {
        method: "POST",
        headers: request.headers,
        body: request.body,
      },
      { timeoutMs: 20_000 },
    );

    if (res.status === 429) throw new RateLimitError();

    if (!res.ok) {
      const errText = (await res.text()).slice(0, 180);
      throw new Error(`Groq API error ${res.status}: ${errText}`);
    }

    const data = (await res.json()) as GroqResponse;
    const content = data.choices?.[0]?.message?.content ?? "";
    log.debug(`LLM response: ${content.slice(0, 80)}`, this.debug);
    return content.trim();
  }

  async completeJSON<T>(systemPrompt: string, userPrompt: string, fallback: T): Promise<T> {
    try {
      const raw = await this.complete(
        `${systemPrompt}\n\nRespond ONLY with valid JSON. No markdown, no backticks, no preamble.`,
        userPrompt,
        { temperature: 0.3 },
      );
      const cleaned = raw.replace(/```json\s*|```/g, "").trim();
      return JSON.parse(cleaned) as T;
    } catch (err) {
      if (err instanceof RateLimitError) throw err;
      log.warn(`JSON parse failed, using fallback: ${err instanceof Error ? err.message : err}`);
      return fallback;
    }
  }
}
