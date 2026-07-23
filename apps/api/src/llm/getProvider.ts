import type { LLMProvider } from './LLMProvider';
import { DashScopeProvider } from './DashScopeProvider';
import { GeminiProvider } from './GeminiProvider';

export function getLLMProvider(): LLMProvider {
  const provider = process.env.LLM_PROVIDER?.toLowerCase();
  if (provider === 'gemini') {
    return new GeminiProvider();
  }
  return new DashScopeProvider();
}
