// The owner's controls over paid AI: the switch, the daily spending limit and its warnings.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { create_votic_handler } from "../votic_server.js";
import { create_usage_store } from "../app_parts/ai_usage.js";

const rates = { input: 10, cached: 10, cache_write: 10, output: 10 };
// 100,000 tokens at $10 per million: each call holds one dollar until it settles.
const call = (user_id = "a") => ({ user_id, feature: "ask-votic", model: "test", input_bound: 50_000, output_bound: 50_000, rates });
const open_env = { VOTIC_AI_USER_MONTHLY_BUDGET_USD: "1000", VOTIC_AI_MONTHLY_BUDGET_USD: "1000", VOTIC_AI_USER_CONCURRENCY: "100", VOTIC_AI_USER_RATE_LIMIT: "100", VOTIC_AI_MONTHLY_TOKENS: "100000000" };
const paused = (error) => error.code === "AI_PAUSED" && error.status === 429;

test("the switch stops new AI calls at once, survives a restart and can be turned back on", () => {
  const dir = mkdtempSync(join(tmpdir(), "ai-switch-"));
  const path = join(dir, "usage.sqlite");
  let store = create_usage_store(open_env, { path });
  try {
    const running = store.reserve(call());
    store.controls.set_on(false);
    assert.throws(() => store.reserve(call()), paused);
    // A call that had already started still settles.
    store.finish(running, { status: "unknown", rejected: true });
    assert.equal(store.controls.status(100).spent_today, 0);
    store.close();
    store = create_usage_store(open_env, { path });
    assert.equal(store.controls.status(100).on, false);
    assert.throws(() => store.reserve(call()), paused);
    // A damaged setting stops spending instead of allowing it.
    const db = new DatabaseSync(path);
    db.exec("UPDATE ai_controls SET value='?' WHERE name='switch'");
    db.close();
    assert.throws(() => store.reserve(call()), paused);
    store.controls.set_on(true);
    assert.ok(store.reserve(call()));
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("everyone shares the daily limit, which warns at each step once and starts again the next day", () => {
  let time = new Date("2026-12-10T10:00:00.000Z");
  const warnings = [];
  const store = create_usage_store({ ...open_env, VOTIC_AI_DAILY_BUDGET_USD: "5" }, { now: () => time, log: { warn: (line) => warnings.push(line) } });
  try {
    for (const user of ["a", "b", "c", "d", "e"]) store.reserve(call(user));
    assert.throws(() => store.reserve(call("f")), paused);
    assert.throws(() => store.reserve(call("g")), paused);
    assert.deepEqual(warnings.map((line) => /reached (\d+)%/.exec(line)[1]), ["50", "80", "100"]);
    assert.equal(store.controls.status(1000).spent_today, 5);
    time = new Date("2026-12-11T00:00:00.000Z");
    assert.ok(store.reserve(call("f")));
    assert.equal(store.controls.status(1000).spent_today, 1);
  } finally { store.close(); }
});

test("a limit that refuses a call warns the owner even when spending had not reached it", () => {
  const warnings = [];
  const store = create_usage_store({ ...open_env, VOTIC_AI_DAILY_BUDGET_USD: "0.4" }, { log: { warn: (line) => warnings.push(line) } });
  try {
    assert.throws(() => store.reserve(call()), paused);
    assert.match(warnings.join(), /reached 100%/);
    assert.equal(store.records().length, 0);
  } finally { store.close(); }
});

test("the limit is $10 a day unless the server sets another, and an invalid one refuses to start", () => {
  const store = create_usage_store(open_env, { log: { warn() {} } });
  try {
    assert.equal(store.controls.status(100).daily_budget, 10);
    for (let i = 0; i < 10; i++) assert.ok(store.reserve(call()));
    assert.throws(() => store.reserve(call()), paused);
  } finally { store.close(); }
  const other = create_usage_store({ VOTIC_AI_DAILY_BUDGET_USD: "25" });
  assert.equal(other.controls.status(100).daily_budget, 25);
  other.close();
  assert.throws(() => create_usage_store({ VOTIC_AI_DAILY_BUDGET_USD: "0" }), /positive/);
});

test("only an administrator can use the switch, and built-in help still answers while AI is off", async () => {
  const usageStore = create_usage_store(open_env);
  let paid = 0;
  const handler = create_votic_handler({
    env: { OPENAI_API_KEY: "test-key", VOTIC_FEEDBACK_ADMIN_UIDS: "admin", VOTIC_AI_DAILY_LIMIT: "2" }, usageStore,
    authorize: (request) => ({ uid: String(request.headers.authorization).slice(7) }), authorize_premium: async () => true,
    fetch_impl: async () => { paid += 1; throw new Error("not reached"); }, logger: { warn() {}, error() {} },
  });
  const server = createServer(handler);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const post = async (path, body, uid) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${uid}`, "X-Votic-AI-Consent": "1" }, body: JSON.stringify(body) });
    return { status: response.status, json: await response.json() };
  };
  try {
    assert.equal((await post("/api/admin/feedback/ai", { on: false }, "person")).status, 403);
    assert.equal((await post("/api/admin/feedback/ai", { on: "off" }, "admin")).status, 400);
    assert.equal((await post("/api/admin/feedback/ai", {}, "admin")).json.on, true);
    assert.equal((await post("/api/admin/feedback/ai", { on: false }, "admin")).json.on, false);
    const help = await post("/api/help", { question: "How do I upload?" }, "person");
    assert.equal(help.status, 200);
    assert.equal(help.json.mode, "built-in");
    const about = { question: "What is this about?", document: { title: "Lease", sections: [{ heading: "One", text: "Rent is due monthly." }] } };
    for (let i = 0; i < 3; i++) {
      const refused = await post("/api/help", about, "person");
      assert.equal(refused.status, 200);
      assert.match(refused.json.answer, /taking a short break.*Your document remains open/);
      // Asking again can't help while AI is off, so the app is not told to offer it.
      assert.equal(refused.json.retryable, undefined);
    }
    assert.equal(paid, 0);
    // Those refusals passed the day's limit of two calls, yet none counted: turning AI on works at once.
    await post("/api/admin/feedback/ai", { on: true }, "admin");
    await post("/api/help", about, "person");
    assert.equal(paid, 1);
  } finally { await new Promise((done) => server.close(done)); usageStore.close(); }
});

test("raising the limit the same day starts its warnings again, and a failed warning never blocks a call", () => {
  const dir = mkdtempSync(join(tmpdir(), "ai-limit-"));
  const path = join(dir, "usage.sqlite");
  const warnings = [];
  const time = new Date("2026-12-10T10:00:00.000Z");
  const open = (limit, log = { warn: (line) => warnings.push(line) }) =>
    create_usage_store({ ...open_env, VOTIC_AI_DAILY_BUDGET_USD: limit }, { path, now: () => time, log });
  let store = open("1");
  try {
    store.reserve(call());
    assert.match(warnings.at(-1), /100% of today's \$1\.00/);
    store.close();
    store = open("4");
    store.reserve(call());
    assert.match(warnings.at(-1), /50% of today's \$4\.00/);
    store.close();
    store = open("5", { warn: () => { throw new Error("log is full"); } });
    assert.ok(store.reserve(call()));
    assert.ok(store.reserve(call()));
    assert.ok(store.reserve(call()));
    assert.throws(() => store.reserve(call()), paused);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("a scanned PDF refused by the daily limit is told so, not that the file is damaged", async () => {
  const usageStore = create_usage_store({ ...open_env, VOTIC_AI_DAILY_BUDGET_USD: "0.000001" }, { log: { warn() {} } });
  let paid = 0;
  const handler = create_votic_handler({
    env: { OPENAI_API_KEY: "test-key" }, usageStore, authorize: () => ({ uid: "person" }), authorize_premium: async () => true,
    extract_document: async () => { throw Object.assign(new Error("scanned pdf"), { code: "PDF_OCR_REQUIRED" }); },
    fetch_impl: async () => { paid += 1; throw new Error("not reached"); }, logger: { warn() {}, error() {} },
  });
  const server = createServer(handler);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/extract`, {
      method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Votic-Filename": "scan.pdf", "X-Votic-AI-Consent": "1" }, body: Buffer.from("%PDF-1.4\nscan") });
    assert.equal(response.status, 429);
    assert.match((await response.json()).error, /reached today's limit/);
    assert.equal(paid, 0);
  } finally { await new Promise((done) => server.close(done)); usageStore.close(); }
});
