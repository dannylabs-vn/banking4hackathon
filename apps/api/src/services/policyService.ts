import { LLMProvider } from '../llm/LLMProvider';
import { getAllChunks } from '../rag/store';
import { retrieveTopK } from '../rag/retrieve';
import { embedText } from '../rag/embed';

export interface PolicyQueryResult {
  answer: string;
  citations: { bank: string; section: string }[];
  belowThreshold: boolean;
  error?: boolean;
}

export async function queryPolicy(question: string, llm: LLMProvider): Promise<PolicyQueryResult> {
  try {
    const queryEmbedding = await embedText(question);
    const chunks = getAllChunks();
    const top = retrieveTopK(queryEmbedding, chunks, 5);

    if (top.length === 0) {
      return { answer: 'not found in the documents', citations: [], belowThreshold: true };
    }

    const answer = await llm.answerPolicyQuery(
      question,
      top.map((t) => ({ text: t.chunk.text, bank: t.chunk.bank, section: t.chunk.section }))
    );

    // Deduplicate citations based on bank + section
    const uniqueCitations = Array.from(new Set(top.map(t => `${t.chunk.bank}|${t.chunk.section}`)))
      .map(str => {
        const [bank, section] = str.split('|');
        return { bank, section };
      });

    return {
      answer,
      citations: uniqueCitations,
      belowThreshold: false,
    };
  } catch (err) {
    return { answer: 'not found in the documents', citations: [], belowThreshold: true, error: true };
  }
}
