import { test } from "node:test";
import assert from "node:assert/strict";
import { ComparisonRateLimitError, ComparisonRequestSizeError, comparisonConfig, groqEndpoint, requestComparison } from "../lib/ai-comparison";

const description = "Required: Build reports using SQL joins.\nPreferred: Power BI dashboards.";
const evidence = [
  { section: "Experience", excerpt: "Database project with grouped reports", line: 4 },
  { section: "Skills", excerpt: "Power BI", line: 9 },
];

function mockGroq(content: string | null, finishReason = "stop") {
  const calls: { url: string; init: RequestInit }[] = [];
  const request = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const body = { choices: [{ finish_reason: finishReason, message: { content } }] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { calls, request };
}

const items = (lines: { title: string; evidence: string }[]) =>
  JSON.stringify({ items: lines.map(({ title, evidence }) => ({ title, required: true, evidence, partial: false })) });

test("config needs both the Groq key and a model", () => {
  const saved = { key: process.env.GROQ_API_KEY, model: process.env.GROQ_COMPARISON_MODEL };
  try {
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_COMPARISON_MODEL;
    assert.equal(comparisonConfig(), null);
    process.env.GROQ_API_KEY = "gsk_test";
    assert.equal(comparisonConfig(), null, "no model set");
    process.env.GROQ_COMPARISON_MODEL = "example-model";
    assert.deepEqual(comparisonConfig(), { apiKey: "gsk_test", model: "example-model" });
  } finally {
    if (saved.key === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = saved.key;
    if (saved.model === undefined) delete process.env.GROQ_COMPARISON_MODEL; else process.env.GROQ_COMPARISON_MODEL = saved.model;
  }
});

test("sends the request to Groq in JSON mode with the API key", async () => {
  const { calls, request } = mockGroq(items([{ title: "Build reports using SQL joins", evidence: "4" }]));
  await requestComparison({ apiKey: "gsk_test", model: "example-model" }, description, evidence, request);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, groqEndpoint);
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer gsk_test");
  const body = JSON.parse(String(calls[0].init.body));
  assert.equal(body.model, "example-model");
  assert.deepEqual(body.response_format, { type: "json_object" });
  assert.equal(body.messages[0].role, "system");
  assert.equal(body.messages[1].role, "user");
  assert.equal(body.store, undefined, "store is an OpenAI-only option and is not sent");
});

test("returns validated requirements that cite CV lines", async () => {
  const { request } = mockGroq(items([{ title: "Build reports using SQL joins", evidence: "4" }]));
  const result = await requestComparison({ apiKey: "k", model: "m" }, description, evidence, request);
  assert.equal(result.length, 1);
  assert.equal(result[0].title, "Build reports using SQL joins");
  assert.equal(result[0].evidence, "4");
});

test("rejects requirement text that is not in the job description", async () => {
  const { request } = mockGroq(items([{ title: "Expert Kubernetes administration", evidence: "4" }]));
  await assert.rejects(requestComparison({ apiKey: "k", model: "m" }, description, evidence, request), /did not match/);
});

test("rejects citations to CV lines that were not sent", async () => {
  const { request } = mockGroq(items([{ title: "Build reports using SQL joins", evidence: "99" }]));
  await assert.rejects(requestComparison({ apiKey: "k", model: "m" }, description, evidence, request));
});

test("reports Groq rate limiting and rounds the provider retry window up", async () => {
  const config = { apiKey: "k", model: "m" };
  for (const [header, expected] of [["36.045", 37], [null, null]] as const) {
    await assert.rejects(requestComparison(config, description, evidence, async () =>
      new Response(null, { status: 429, headers: header ? { "retry-after": header } : {} })),
    (error) => error instanceof ComparisonRateLimitError && error.retryAfterSeconds === expected);
  }
});

test("distinguishes a Groq request size limit", async () => {
  await assert.rejects(requestComparison({ apiKey: "k", model: "m" }, description, evidence, async () =>
    new Response(null, { status: 413 })), ComparisonRequestSizeError);
});

test("rejects cut-off output, non-JSON output, and empty output", async () => {
  const config = { apiKey: "k", model: "m" };
  await assert.rejects(requestComparison(config, description, evidence, mockGroq(items([{ title: "Build reports using SQL joins", evidence: "4" }]), "length").request), /unavailable/);
  await assert.rejects(requestComparison(config, description, evidence, mockGroq("not json").request), /did not match/);
  await assert.rejects(requestComparison(config, description, evidence, mockGroq(null).request), /unavailable/);
});
