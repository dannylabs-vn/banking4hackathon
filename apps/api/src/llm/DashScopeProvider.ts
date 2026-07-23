import OpenAI from 'openai';
import type { LLMProvider, ExtractIntentResult, PolicyChunkContext } from './LLMProvider';
import { EXTRACT_INTENT_TOOL, EXTRACT_INTENT_SYSTEM_PROMPT } from './prompts/extractIntent';
import { EXPLAIN_RESULT_SYSTEM_PROMPT } from './prompts/explainResult';
import { POLICY_ANSWER_SYSTEM_PROMPT } from './prompts/policyAnswer';

// Falls back to a placeholder so the SDK constructor doesn't throw at server boot when
// no key is configured yet — /calculate and /packages don't depend on this client at all.
// A real call with the placeholder key will fail cleanly at request time, which the
// /chat and /policy-query routes already catch and degrade from (see their try/catch).
function getClient() {
  return new OpenAI({
    apiKey: process.env.DASHSCOPE_API_KEY || 'unset-configure-DASHSCOPE_API_KEY-in-.env',
    baseURL: process.env.DASHSCOPE_BASE_URL || 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
  });
}

const MODEL = process.env.DASHSCOPE_MODEL ?? 'qwen-plus';

/** DashScope (Qwen) implementation of LLMProvider, via its OpenAI-compatible endpoint. */
export class DashScopeProvider implements LLMProvider {
  async extractIntent(
    message: string,
    history: { role: 'user' | 'assistant'; content: string }[] = []
  ): Promise<ExtractIntentResult> {
    const response = await getClient().chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: EXTRACT_INTENT_SYSTEM_PROMPT },
        ...history,
        { role: 'user', content: message },
      ],
      tools: [EXTRACT_INTENT_TOOL],
      tool_choice: { type: 'function', function: { name: 'extract_loan_intent' } },
      temperature: 0.1,
    });

    const toolCall = response.choices[0]?.message?.tool_calls?.[0];
    if (!toolCall) return { profile: {}, raw: response };

    const profile = JSON.parse(toolCall.function.arguments);
    return { profile, raw: response };
  }

  async explainResult(scoreLog: unknown): Promise<AsyncIterable<string>> {
    const stream = await getClient().chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: EXPLAIN_RESULT_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify(scoreLog) },
      ],
      stream: true,
      temperature: 0.3,
    });

    async function* iterate() {
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) yield delta;
      }
    }
    return iterate();
  }

  async answerPolicyQuery(question: string, contextChunks: PolicyChunkContext[]): Promise<string> {
    const context = contextChunks.map((c) => `[${c.bank} — ${c.section}]\n${c.text}`).join('\n\n');
    const response = await getClient().chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: POLICY_ANSWER_SYSTEM_PROMPT },
        { role: 'user', content: `Excerpts:\n${context}\n\nQuestion: ${question}` },
      ],
      temperature: 0,
    });
    return response.choices[0]?.message?.content ?? 'not found in the documents';
  }
}
