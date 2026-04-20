import type { ReflectConfig } from "../types/index.js";
import { log } from "../utils/logger.js";

export class RateLimitError extends Error {
  constructor() {
    super("Rate limited by Groq API. Too many requests.");
    this.name = "RateLimitError";
  }
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface GroqResponse {
  choices: Array<{
    message: { content: string };
  }>;
}

export class LLMClient {
  private apiKey: string;
  private model: string;
  private baseUrl = "https://api.groq.com/openai/v1";
  private debug: boolean;

  constructor(config: ReflectConfig) {
    this.apiKey = config.groqApiKey;
    this.model = config.groqModel;
    this.debug = config.debug;
  }

  async complete(
    systemPrompt: string,
    userPrompt: string,
    options?: { temperature?: number; maxTokens?: number }
  ): Promise<string> {
    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];

    const body = {
      model: this.model,
      messages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.maxTokens ?? 1024,
    };

    log.debug(`LLM request: ${userPrompt.slice(0, 80)}...`, this.debug);

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (res.status === 429) {
      throw new RateLimitError();
    }

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Groq API error ${res.status}: ${errText}`);
    }

    const data = (await res.json()) as GroqResponse;
    const content = data.choices[0]?.message?.content ?? "";

    log.debug(`LLM response: ${content.slice(0, 80)}...`, this.debug);
    return content.trim();
  }

  async completeJSON<T>(
    systemPrompt: string,
    userPrompt: string,
    fallback: T
  ): Promise<T> {
    try {
      const raw = await this.complete(
        systemPrompt + "\n\nRespond ONLY with valid JSON. No markdown, no backticks, no preamble.",
        userPrompt,
        { temperature: 0.3 }
      );

      // strip markdown fences if present
      const cleaned = raw.replace(/```json\s*|```/g, "").trim();
      return JSON.parse(cleaned) as T;
    } catch (err) {
      if (err instanceof RateLimitError) throw err;
      log.warn(`JSON parse failed, using fallback: ${err}`);
      return fallback;
    }
  }
}
