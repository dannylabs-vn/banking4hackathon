import { describe, it, expect, vi, afterEach } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createChatRouter } from "./chat.route";
import type { LLMProvider } from "../llm/LLMProvider";

/**
 * Integration tests for /chat. The LLM provider is mocked via createChatRouter's
 * injection point — no DashScope credentials or network calls are involved.
 * Each test boots a real Express server on an ephemeral port and talks HTTP to it.
 */

const VALID_PROFILE = {
  muc_dich: "mua_xe",
  so_tien: 300_000_000,
  thoi_han_thang: 36,
  thu_nhap_hang_thang: 20_000_000,
  no_hien_tai_hang_thang: 0,
  uu_tien: ["lai_suat_thap"],
};

function createMockLLM(overrides: Partial<LLMProvider> = {}): LLMProvider {
  return {
    extractIntent: vi.fn().mockResolvedValue({ profile: {}, raw: null }),
    explainResult: vi.fn().mockResolvedValue((async function* () {})()),
    answerPolicyQuery: vi.fn().mockResolvedValue(""),
    ...overrides,
  };
}

const servers: Server[] = [];

async function startServer(llm: LLMProvider): Promise<string> {
  const app = express();
  app.use(express.json());
  app.use("/chat", createChatRouter(llm));
  const server = app.listen(0);
  servers.push(server);
  await new Promise<void>((resolve) => server.on("listening", resolve));
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

afterEach(() => {
  while (servers.length) {
    const server = servers.pop()!;
    server.closeAllConnections();
    server.close();
  }
});

function postChat(baseUrl: string, body: unknown) {
  return fetch(`${baseUrl}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Extracts and parses the JSON payload of one named SSE event from a raw stream body. */
function readSseEvent(body: string, event: string): any {
  const match = body.match(new RegExp(`event: ${event}\\ndata: (.+)\\n`));
  expect(match, `expected an SSE '${event}' event in:\n${body}`).not.toBeNull();
  return JSON.parse(match![1]);
}

describe("POST /chat", () => {
  it("asks for the next missing field in the adaptive follow-up loop", async () => {
    const llm = createMockLLM({
      extractIntent: vi.fn().mockResolvedValue({
        profile: { muc_dich: "mua_xe", so_tien: 300_000_000 },
        raw: null,
      }),
    });
    const baseUrl = await startServer(llm);

    const res = await postChat(baseUrl, {
      sessionId: "s1",
      message: "I need 300M to buy a car",
    });
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.stage).toBe("adaptive_followup");
    expect(json.missingFields).toEqual([
      "thoi_han_thang",
      "thu_nhap_hang_thang",
    ]);
    expect(json.reply).toContain("thoi han thang");
  });

  it("caps the follow-up loop at 3 turns and falls back to the manual form", async () => {
    const llm = createMockLLM({
      extractIntent: vi.fn().mockResolvedValue({
        profile: { muc_dich: "mua_xe", so_tien: 300_000_000 },
        raw: null,
      }),
    });
    const baseUrl = await startServer(llm);

    const stages: string[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await postChat(baseUrl, {
        sessionId: "s2",
        message: "still not telling you",
      });
      stages.push((await res.json()).stage);
    }

    expect(stages).toEqual([
      "adaptive_followup",
      "adaptive_followup",
      "fallback_to_manual_form",
    ]);
  });

  it("degrades gracefully when extractIntent throws", async () => {
    const llm = createMockLLM({
      extractIntent: vi
        .fn()
        .mockRejectedValue(new Error("DashScope unreachable")),
    });
    const baseUrl = await startServer(llm);

    const res = await postChat(baseUrl, {
      sessionId: "s3",
      message: "anything",
    });
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.stage).toBe("fallback_to_manual_form");
    expect(json.error).toBe(true);
    expect(json.reply).toBeTruthy();
  });

  it("streams ranked results and the explanation over SSE once the profile is complete", async () => {
    const explainResult = vi.fn().mockResolvedValue(
      (async function* () {
        yield "Top pick: ";
        yield "Vietcombank.";
      })(),
    );
    const llm = createMockLLM({
      extractIntent: vi
        .fn()
        .mockResolvedValue({ profile: { ...VALID_PROFILE }, raw: null }),
      explainResult,
    });
    const baseUrl = await startServer(llm);

    const res = await postChat(baseUrl, {
      sessionId: "s4",
      message: "need 300M for a car, 36 months, income 20M",
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const body = await res.text();

    // 1. The results event carries the authoritative Decision Engine numbers.
    const results = readSseEvent(body, "results");
    expect(results.stage).toBe("results");
    expect(results.ranked.length).toBeGreaterThan(0);
    expect(results.ranked[0].bank).toBe("Vietcombank");
    expect(results.ranked[0].monthlyPayment).toBe(10_208_333);

    // 2. The explanation arrives as streamed deltas, terminated by `done`.
    expect(readSseEvent(body, "explanation").delta).toBe("Top pick: ");
    expect(body).toContain("Vietcombank.");
    expect(body).toContain("event: done");

    // 3. The LLM narrated the actual score log — it did not receive or produce numbers.
    expect(explainResult).toHaveBeenCalledWith(
      expect.objectContaining({
        profile: expect.any(Object),
        ranked: expect.any(Array),
        rejected: expect.any(Array),
      }),
    );
  });

  it("still delivers results when the explanation step fails", async () => {
    const llm = createMockLLM({
      extractIntent: vi
        .fn()
        .mockResolvedValue({ profile: { ...VALID_PROFILE }, raw: null }),
      explainResult: vi.fn().mockRejectedValue(new Error("stream broke")),
    });
    const baseUrl = await startServer(llm);

    const res = await postChat(baseUrl, {
      sessionId: "s5",
      message: "full profile",
    });
    const body = await res.text();

    const results = readSseEvent(body, "results");
    expect(results.ranked.length).toBeGreaterThan(0);
    expect(readSseEvent(body, "explanation_error").message).toBeTruthy();
  });

  it("politely declines an implausible loan amount with a clear reason", async () => {
    const llm = createMockLLM({
      extractIntent: vi.fn().mockResolvedValue({
        profile: {
          ...VALID_PROFILE,
          so_tien: 60_000_000_000,
        },
        raw: null,
      }),
    });
    const baseUrl = await startServer(llm);

    const res = await postChat(baseUrl, {
      sessionId: "s6",
      message: "I want to borrow 60B VND for a car",
    });
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.stage).toBe("fallback_to_manual_form");
    expect(json.rejectedReason).toContain("50,000,000,000 VND");
    expect(json.reply).toContain("I’m sorry");
    expect(json.reply).toContain(json.rejectedReason);
  });
});
