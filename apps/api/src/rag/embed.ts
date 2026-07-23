import OpenAI from "openai";

const client = new OpenAI({
  apiKey:
    process.env.DASHSCOPE_API_KEY ||
    "unset-configure-DASHSCOPE_API_KEY-in-.env",
  baseURL: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
});

export async function embedText(text: string): Promise<number[]> {
  const response = await client.embeddings.create({
    model: process.env.DASHSCOPE_EMBEDDING_MODEL ?? "text-embedding-v3",
    input: text,
  });
  return response.data[0].embedding;
}
