const API_BASE = process.env.DEMO_SMOKE_BASE_URL ?? 'http://localhost:4000';
const CHAT_TIMEOUT_MS = 45_000;

type SmokeStatus = 'PASS' | 'FAIL';

interface SmokeResult {
  name: string;
  status: SmokeStatus;
  detail: string;
}

interface ChatResponse {
  reply?: string;
  stage?: string;
  missingFields?: string[];
  rejectedReason?: string;
  ranked?: unknown[];
}

async function postJson(path: string, body: unknown): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

  try {
    return await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function readChatResponse(response: Response): Promise<ChatResponse> {
  const contentType = response.headers.get('content-type') ?? '';

  if (!contentType.includes('text/event-stream')) {
    return response.json() as Promise<ChatResponse>;
  }

  const body = await response.text();
  const match = body.match(/event: results\ndata: (.+)\n/);
  if (!match) {
    throw new Error(`SSE stream did not include a results event. Body: ${body}`);
  }

  return JSON.parse(match[1]) as ChatResponse;
}

async function runScenario(name: string, execute: () => Promise<void>): Promise<SmokeResult> {
  try {
    await execute();
    return { name, status: 'PASS', detail: 'Scenario behaved as expected.' };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { name, status: 'FAIL', detail: message };
  }
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function scenarioHappyPath() {
  const response = await postJson('/chat', {
    sessionId: `demo-happy-${Date.now()}`,
    message: 'I need 300M VND to buy a car, income 20M per month, for 36 months, prioritize low interest.',
  });

  assert(response.ok, `Expected HTTP 200, received ${response.status}`);
  const chat = await readChatResponse(response);

  assert(chat.stage === 'results', `Expected stage results, received ${chat.stage}`);
  assert(Array.isArray(chat.ranked) && chat.ranked.length > 0, 'Expected at least one ranked recommendation.');
}

async function scenarioMissingInfo() {
  const response = await postJson('/chat', {
    sessionId: `demo-missing-${Date.now()}`,
    message: 'I need 300M VND to buy a car.',
  });

  assert(response.ok, `Expected HTTP 200, received ${response.status}`);
  const chat = await readChatResponse(response);

  assert(chat.stage === 'adaptive_followup', `Expected adaptive_followup, received ${chat.stage}`);
  assert(
    Array.isArray(chat.missingFields) && chat.missingFields.length > 0,
    'Expected missingFields to identify what the advisor needs next.',
  );
  assert(Boolean(chat.reply), 'Expected a follow-up reply.');
}

async function scenarioImplausibleAmountDecline() {
  const response = await postJson('/chat', {
    sessionId: `demo-decline-${Date.now()}`,
    message: 'I want to borrow 60000000000 VND to buy a car, income 20M per month, for 36 months.',
  });

  assert(response.ok, `Expected HTTP 200, received ${response.status}`);
  const chat = await readChatResponse(response);

  assert(chat.stage === 'fallback_to_manual_form', `Expected fallback_to_manual_form, received ${chat.stage}`);
  assert(Boolean(chat.rejectedReason), 'Expected a clear rejectedReason for the implausible amount.');
  assert(
    typeof chat.reply === 'string' && chat.reply.toLowerCase().includes('sorry'),
    'Expected a polite decline message rather than a raw validation error.',
  );
}

async function main() {
  console.log(`Running demo smoke tests against ${API_BASE}`);
  console.log('Note: /chat scenarios require the local API server to be running and DASHSCOPE_API_KEY to be configured.');

  const results = await Promise.all([
    runScenario('Happy path ranked recommendation', scenarioHappyPath),
    runScenario('Missing information follow-up', scenarioMissingInfo),
    runScenario('Implausible amount polite decline', scenarioImplausibleAmountDecline),
  ]);

  for (const result of results) {
    console.log(`${result.status === 'PASS' ? '✓' : '✗'} ${result.status} — ${result.name}`);
    console.log(`  ${result.detail}`);
  }

  const failed = results.filter((result) => result.status === 'FAIL');
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
