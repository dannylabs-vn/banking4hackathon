import rateLimit from 'express-rate-limit';

// Applied only to LLM-backed routes (/chat, /policy-query) to control cost and abuse.
export const llmRouteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: { error: 'Too many requests, please slow down.' },
});
