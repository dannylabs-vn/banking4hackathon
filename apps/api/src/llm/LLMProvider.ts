export interface ExtractIntentResult {
  profile: Record<string, unknown>;
  raw: unknown;
}

export interface PolicyChunkContext {
  text: string;
  bank: string;
  section: string;
}

/**
 * Provider-agnostic interface. The routes and business logic depend only on this —
 * never on a specific vendor SDK. Swapping DashScope for Claude later (once a key
 * is available) means adding one new class, not touching any route.
 */
export interface LLMProvider {
  extractIntent(
    message: string,
    conversationHistory?: { role: 'user' | 'assistant'; content: string }[]
  ): Promise<ExtractIntentResult>;

  explainResult(scoreLog: unknown): Promise<AsyncIterable<string>>;

  answerPolicyQuery(question: string, contextChunks: PolicyChunkContext[]): Promise<string>;
}
