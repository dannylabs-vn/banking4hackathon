"use client";

import { useState } from "react";
import { sendChatMessage, type ChatResponse, type RankedOffer } from "../../lib/api";
import { TrustLedger } from "../../components/TrustLedger";
import { useLanguage } from "../../context/LanguageContext";

interface Message {
  role: "user" | "assistant";
  text: string;
  stage?: string;
  ranked?: RankedOffer[];
  explanation?: string;
  citations?: { bank: string; section: string }[];
}

export default function Advisor() {
  const { t } = useLanguage();
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      text: "",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualFallback, setManualFallback] = useState<ChatResponse | null>(null);
  const sessionId = "demo-session";

  function updateLastAssistant(partial: Partial<Message>) {
    setMessages((current) => {
      const copy = [...current];
      const lastIndex = copy.length - 1;
      if (lastIndex < 0 || copy[lastIndex].role !== "assistant") return current;
      copy[lastIndex] = { ...copy[lastIndex], ...partial };
      return copy;
    });
  }

  async function send() {
    if (!input.trim() || sending) return;
    const userMessage = input.trim();
    setMessages((m) => [...m, { role: "user", text: userMessage }]);
    setInput("");
    setSending(true);
    setError(null);

    try {
      let streamed = false;
      const res = await sendChatMessage(sessionId, userMessage, {
        onResults: (r) => {
          streamed = true;
          setMessages((m) => [
            ...m,
            {
              role: "assistant",
              text: r.reply,
              stage: r.stage,
              ranked: r.ranked,
              citations: r.citations,
            },
          ]);
        },
        onExplanation: (partial) => {
          updateLastAssistant({ explanation: partial });
        },
      });

      if (!streamed) {
        const assistantMessage: Message = {
          role: "assistant",
          text: res.reply,
          stage: res.stage,
          citations: res.citations,
          explanation: res.explanation,
          ranked: res.ranked,
        };
        setMessages((m) => [...m, assistantMessage]);
        if (res.stage === "fallback_to_manual_form") setManualFallback(res);
      } else if (res.explanationError) {
        updateLastAssistant({ explanation: res.explanationError });
      }
    } catch {
      const message = t("unableToReachAdvisor");
      setError(message);
      setMessages((m) => [...m, { role: "assistant", text: message, stage: "fallback_to_manual_form" }]);
    } finally {
      setSending(false);
    }
  }

  // Use welcome message from translations for the first message
  const displayMessages = messages.map((m, i) => {
    if (i === 0 && m.role === "assistant" && m.text === "") {
      return { ...m, text: t("welcomeAiMsg") };
    }
    return m;
  });

  return (
    <main style={{ display: "grid", gap: "1.5rem" }}>
      <section className="payline-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <span className="badge-lime-pill">{t("aiConversationalEngine")}</span>
            <h1 style={{ fontSize: "2.2rem", fontWeight: 750, marginTop: "0.4rem", marginBottom: "0.3rem" }}>
              {t("aiLoanAdvisor")}
            </h1>
            <p style={{ color: "#64748b", fontSize: "0.95rem", margin: 0 }}>
              {t("aiAdvisorDesc")}
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <span className="badge-gray-pill">{t("sseStreamingEnabled")}</span>
            <span className="badge-lime-soft">{t("dashScopeQwenPowered")}</span>
          </div>
        </div>
      </section>

      {error && (
        <div className="payline-card" style={{ borderColor: "#fecaca", background: "#fef2f2", color: "#b91c1c" }}>
          {error}
        </div>
      )}

      {manualFallback && (
        <div className="payline-card" style={{ borderColor: "#fed7aa", background: "#fff7ed", color: "#9a3412" }}>
          <strong>{t("manualFormFallback")}</strong> {manualFallback.reply} {t("switchToComparison")}
        </div>
      )}

      <div className="chat-frame">
        <div className="chat-box">
          <div className="chat-messages">
            {displayMessages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "bubble-user" : "bubble-assistant"}>
                <div style={{ fontSize: "0.8rem", fontWeight: 700, opacity: 0.7, marginBottom: "0.3rem" }}>
                  {m.role === "user" ? t("you") : t("paylineAdvisor")}
                </div>
                <div>{m.text}</div>

                {m.ranked && m.ranked.length > 0 && (
                  <div style={{ display: "grid", gap: "0.6rem", marginTop: "0.8rem" }}>
                    {m.ranked.map((r, idx) => (
                      <div key={r.packageId} className="recommendation-mini-card">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span className="badge-lime-pill">#{idx + 1} {t("recommendation")}</span>
                          <span style={{ fontSize: "0.82rem", color: "#64748b" }}>{t("score")}: {r.score}</span>
                        </div>
                        <div style={{ fontSize: "1.1rem", fontWeight: 750, marginTop: "0.3rem" }}>{r.bank}</div>
                        <div style={{ color: "#0f172a", fontWeight: 700, fontSize: "0.95rem" }}>
                          {r.monthlyPayment.toLocaleString("en-US")} VND / {t("perMonth").split(" ").pop()}
                        </div>
                        <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: "0.2rem" }}>
                          {t("dtiRatio")}: {Math.round(r.dti * 100)}% &middot; {t("riskLevel")}: {r.riskLevel.toUpperCase()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {m.explanation && (
                  <div style={{
                    marginTop: "0.8rem",
                    padding: "0.85rem",
                    background: "white",
                    borderRadius: "12px",
                    borderLeft: "4px solid #c5f82a",
                    fontSize: "0.9rem",
                    lineHeight: 1.6,
                    whiteSpace: "pre-wrap"
                  }}>
                    {m.explanation}
                  </div>
                )}

                {m.citations && m.citations.length > 0 && (
                  <div style={{ marginTop: "0.75rem", fontSize: "0.82rem" }}>
                    <strong>{t("sourcesCited")}</strong>
                    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginTop: "0.3rem" }}>
                      {m.citations.map((c, idx) => (
                        <span key={idx} className="badge-gray-pill">
                          {c.bank} &mdash; {c.section}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="bubble-assistant" style={{ color: "#64748b" }}>
                {t("analyzingProfile")}
              </div>
            )}
          </div>

          <div style={{ display: "flex", gap: "0.6rem" }}>
            <input
              className="input-pill"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder={t("chatPlaceholder")}
            />
            <button className="btn-pill-lime" onClick={send} disabled={sending || !input.trim()}>
              {t("send")}
            </button>
          </div>
        </div>

        <aside style={{ display: "grid", gap: "1rem", alignContent: "start" }}>
          <TrustLedger
            dti={messages.find((m) => m.ranked && m.ranked.length > 0)?.ranked?.[0]?.dti}
            riskCategory={messages.find((m) => m.ranked && m.ranked.length > 0)?.ranked?.[0]?.riskLevel?.toUpperCase()}
          />

          <div className="payline-card">
            <h3 style={{ fontSize: "1.05rem", fontWeight: 700, marginBottom: "0.6rem" }}>{t("promptTips")}</h3>
            <p style={{ fontSize: "0.85rem", color: "#64748b", lineHeight: 1.5, margin: 0 }}>
              {t("promptTipsDesc")}
            </p>
          </div>

          <div className="payline-card">
            <h3 style={{ fontSize: "1.05rem", fontWeight: 750, marginBottom: "0.4rem" }}>{t("guardrailsActive")}</h3>
            <ul style={{ fontSize: "0.82rem", color: "#64748b", paddingLeft: "1.2rem", margin: 0, lineHeight: 1.6 }}>
              <li>{t("guardrail1")}</li>
              <li>{t("guardrail2")}</li>
              <li>{t("guardrail3")}</li>
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}
