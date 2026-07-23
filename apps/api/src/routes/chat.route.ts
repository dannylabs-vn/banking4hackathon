import { Router } from "express";
import type { LLMProvider } from "../llm/LLMProvider";
import { getLLMProvider } from "../llm/getProvider";
import { validateProfile } from "../validation/profileSchema";
import { runCalculation } from "../services/calculateService";
import { queryPolicy } from "../services/policyService";

const MAX_FOLLOWUP_TURNS = 3;
const MANUAL_FORM_STAGE = "fallback_to_manual_form";
const OUT_OF_SCOPE_DECLINE =
  "I’m sorry, but I can only help with realistic Vietnamese loan scenarios. Please adjust the request in the form below and I’ll calculate it safely.";

interface ChatSession {
  profile: Record<string, unknown>;
  turns: number;
}

/**
 * Chat route factory — takes an optional LLM provider (or defaults to getLLMProvider())
 * so tests can inject a mock without touching external APIs.
 */
export function createChatRouter(llm?: LLMProvider): Router {
  const router = Router();
  // In-memory session state — fine for a demo; swap for Redis/DB before real production use.
  const sessions = new Map<string, ChatSession>();

  router.post("/", async (req, res) => {
    const activeLlm = llm ?? getLLMProvider();
    const { sessionId, message } = req.body as {
      sessionId?: string;
      message?: string;
    };
    if (!sessionId || !message) {
      return res
        .status(400)
        .json({ error: "sessionId and message are required" });
    }

    const session = sessions.get(sessionId) ?? { profile: {}, turns: 0 };

    let extracted: Record<string, unknown>;
    try {
      ({ profile: extracted } = await activeLlm.extractIntent(message));
    } catch {
      // LLM call failed/timed out — same resilience path, not a hard failure.
      return res.json({
        reply:
          "I had trouble processing that — please use the form below instead.",
        profile: session.profile,
        missingFields: [],
        stage: "fallback_to_manual_form",
        error: true,
      });
    }

    // Merge only stated (non-null) values so a later turn can't wipe fields the
    // customer already gave us when the LLM returns null for unstated fields.
    for (const [key, value] of Object.entries(extracted)) {
      if (
        value !== null &&
        value !== undefined &&
        value !== "" &&
        !(typeof value === "number" && value === 0 && session.profile[key])
      ) {
        session.profile[key] = value;
      }
    }
    session.turns += 1;
    sessions.set(sessionId, session);

    const policyKeywords = ['penalty', 'fee', 'document', 'insurance', 'prepay', 'policy', 'term', 'condition'];
    const isPolicy = policyKeywords.some(kw => message.toLowerCase().includes(kw));
    const extractedKeys = Object.keys(extracted).filter(k => extracted[k] !== null && extracted[k] !== undefined);
    
    let intent: 'NUMERIC' | 'POLICY' | 'MIXED' = 'NUMERIC';
    if (isPolicy) {
      if (extractedKeys.length > 0 || session.turns > 1) {
        intent = 'MIXED';
      } else {
        intent = 'POLICY';
      }
    }

    let policyResult = null;
    if (intent === 'POLICY' || intent === 'MIXED') {
      policyResult = await queryPolicy(message, activeLlm);
    }

    if (intent === 'POLICY') {
      return res.json({
        reply: "Here is what I found in the policies:",
        stage: "policy_answer",
        explanation: policyResult?.answer,
        citations: policyResult?.citations
      });
    }

    const { profile, result } = validateProfile(session.profile);

    if (!profile) {
      // Schema-level rejection (e.g. implausible amount) — there is nothing to
      // follow up on; hand off to the manual form with the reason.
      return res.json({
        reply: `${OUT_OF_SCOPE_DECLINE}${result.rejectedReason ? ` Reason: ${result.rejectedReason}.` : ""}`,
        profile: session.profile,
        missingFields: [],
        rejectedReason: result.rejectedReason,
        stage: MANUAL_FORM_STAGE,
      });
    }

    if (!result.valid && session.turns < MAX_FOLLOWUP_TURNS) {
      let reply = `Could you share your ${result.missingFields[0]?.replace(/_/g, " ")}?`;
      if (intent === 'MIXED' && policyResult && !policyResult.error) {
        reply = `${policyResult.answer}\n\nAlso, ${reply.toLowerCase()}`;
      }
      return res.json({
        reply,
        profile: session.profile,
        missingFields: result.missingFields,
        stage: "adaptive_followup",
        citations: policyResult?.citations
      });
    }

    if (!result.valid) {
      // Cap reached — resilience path: fall back to the manual form (design doc §9).
      return res.json({
        reply:
          "Please fill in the remaining details in the form so I can calculate accurate numbers.",
        profile: session.profile,
        missingFields: result.missingFields,
        stage: MANUAL_FORM_STAGE,
      });
    }

    // Profile complete — run the same deterministic calculation /calculate exposes.
    const scoreLog = runCalculation(profile);

    // Stream the response as Server-Sent Events: one `results` event carrying the
    // authoritative numbers, then `explanation` chunks with the LLM narration,
    // then `done`. The narration is presentation-only — numbers come exclusively
    // from the score log in the `results` event, never from the LLM stream.
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const writeEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    writeEvent("results", {
      reply: "Got everything I need — here are your options.",
      stage: "results",
      profile,
      missingFields: [],
      ranked: scoreLog.ranked,
      rejected: scoreLog.rejected,
      citations: policyResult?.citations
    });

    try {
      const stream = await activeLlm.explainResult(scoreLog);
      
      if (intent === 'MIXED' && policyResult && !policyResult.error) {
        writeEvent("explanation", { delta: policyResult.answer + "\n\n---\n\n" });
      }

      for await (const delta of stream) {
        writeEvent("explanation", { delta });
      }
      writeEvent("done", {});
    } catch {
      // Narration failed — the ranked numbers above are already delivered and
      // remain authoritative; the client just shows them without an explanation.
      writeEvent("explanation_error", {
        message: "Explanation unavailable — see the ranked results above.",
      });
    }

    res.end();
  });

  return router;
}

export const chatRouter = createChatRouter();
