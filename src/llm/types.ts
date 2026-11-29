export interface CompletionOptions {
  temperature?: number;
  maxTokens?: number;
}

export interface TextModel {
  complete(systemPrompt: string, userPrompt: string, options?: CompletionOptions): Promise<string>;
  completeJSON<T>(systemPrompt: string, userPrompt: string, fallback: T): Promise<T>;
}
