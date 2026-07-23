import { Router } from 'express';
import { getLLMProvider } from '../llm/getProvider';
import { queryPolicy } from '../services/policyService';

export const policyQueryRouter = Router();

policyQueryRouter.post('/', async (req, res) => {
  const { question } = req.body as { question?: string };
  if (!question) return res.status(400).json({ error: 'question is required' });

  const llm = getLLMProvider();
  const result = await queryPolicy(question, llm);

  if (result.error) {
    return res.status(503).json(result);
  }

  res.json(result);
});
