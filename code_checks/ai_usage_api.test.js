import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AiLimitError, create_usage_store } from "../app_parts/ai_usage.js";
import { add_months } from "../app_parts/ai_credits.js";
import { create_votic_server } from "../votic_server.js";

// The production route end to end: Firebase identity, RevenueCat-verified billing period, credit ledger and AI routes.
const usage = { input_tokens: 1000, output_tokens: 200, total_tokens: 1200 };
const answer = (text) => ({ id: "resp", status: "completed", usage, output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text }] }] });
const provider = (data, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => data });
const document = { title: "Report", sections: [{ heading: "Results", text: "Scores improved." }] };
const document_answer = answer(JSON.stringify({ answer: "They improved.", sectionIndex: 0, sectionTitle: "Results", quote: null }));
// A real one-month billing period that contains today, so the tests don't depend on the calendar date.
const period_start = new Date(Date.now() - 2 * 86400_000);
period_start.setUTCHours(10, 0, 0, 0);
const period = { purchase_date: period_start.toISOString(), expires_date: new Date(add_months(period_start.getTime(), 1)).toISOString() };
const customer = (entitlement = period) => ({ subscriber: { entitlements: entitlement ? { premium: { product_identifier: "votic_plus", ...entitlement } } : {}, subscriptions: { votic_plus: { store: "play_store" } } } });
const base_env = { REVENUECAT_SECRET_API_KEY: "rc-secret", OPENAI_API_KEY: "test-key", VOTIC_MONTHLY_CREDITS: "10" };

async function with_server({ env = {}, revenue_cat = async () => ({ ok: true, json: async () => customer() }), ai = async () => provider(answer("Help")), uid = "plus-user", store, ...options } = {}, run) {
  const full_env = { ...base_env, ...env };
  const usage_store = store || create_usage_store(full_env);
  const server = create_votic_server({ env: full_env, usageStore: usage_store, authorize: () => (uid ? { uid } : true), revenue_cat_fetch_impl: revenue_cat, fetch_impl: ai, logger: { warn() {}, error() {} }, ...options });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  try { await run({ post, store: usage_store, base }); }
  finally { server.closeAllConnections(); server.close(); await once(server, "close"); if (!store) usage_store.close(); }
}
const ai_usage = async (post) => { const response = await post("/api/ai-usage"); return { status: response.status, body: await response.json() }; };

test("AI Usage reports the verified period with a full allowance and never trusts identity or plan from the request", async () => {
  const requested = [];
  await with_server({ revenue_cat: async (url) => { requested.push(url); return { ok: true, json: async () => customer() }; } }, async ({ post }) => {
    const response = await post("/api/ai-usage", { uid: "someone-else", allowance: 999999, used: 0 });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), {
      status: "active", plan: { name: "Votic Plus", free: false },
      monthly: { percentRemaining: 100, allowance: 10, used: 0, remaining: 10, periodStart: period.purchase_date, periodEnd: period.expires_date, resetsAt: period.expires_date, billingPeriodVerified: true },
      purchased: { remaining: 0 }, purchaseProducts: [],
    });
    assert.match(requested[0], /subscribers\/plus-user$/);
  });
});

test("unauthenticated and unverifiable requests never get a percentage", async () => {
  await with_server({ uid: null }, async ({ post }) => assert.equal((await post("/api/ai-usage")).status, 401));
  await with_server({ revenue_cat: async () => ({ ok: false, status: 500, json: async () => ({}) }) }, async ({ post }) => {
    const { status, body } = await ai_usage(post);
    assert.equal(status, 503);
    assert.equal(body.monthly, undefined);
    assert.doesNotMatch(JSON.stringify(body), /rc-secret/);
  });
  await with_server({ env: { REVENUECAT_SECRET_API_KEY: "" } }, async ({ post }) => {
    assert.deepEqual((await ai_usage(post)).body, { status: "not-configured", plan: null, monthly: null, purchased: null, purchaseProducts: [] });
  });
});

test("expired or absent subscriptions receive the Free allowance and pay the standard credit cost", async () => {
  for (const entitlement of [{ purchase_date: "2026-01-01T00:00:00Z", expires_date: "2026-02-01T00:00:00Z" }, null]) {
    let calls = 0;
    await with_server({ revenue_cat: async () => ({ ok: true, json: async () => customer(entitlement) }), ai: async () => { calls += 1; return provider(document_answer); } }, async ({ post }) => {
      const initial = (await ai_usage(post)).body;
      assert.equal(initial.plan.name, "Votic Free");
      assert.equal(initial.monthly.allowance, 75);
      assert.equal((await post("/api/help", { question: "How?", document })).status, 200);
      assert.equal((await ai_usage(post)).body.monthly.used, 1);
      assert.equal(calls, 1);
    });
  }
});

test("only verified Plus users are offered extra credit products", async () => {
  const env = { VOTIC_CREDIT_PRODUCTS_JSON: '{"votic_ai_credits_100":100}' };
  await with_server({ env, creditWallet: {}, revenue_cat: async () => ({ ok: true, json: async () => customer(null) }) }, async ({ post }) => {
    const free = (await ai_usage(post)).body;
    assert.equal(free.plan.name, "Votic Free");
    assert.deepEqual(free.purchaseProducts, []);
  });
  await with_server({ env, creditWallet: {} }, async ({ post }) => {
    const plus = (await ai_usage(post)).body;
    assert.equal(plus.plan.name, "Votic Plus");
    assert.deepEqual(plus.purchaseProducts, ["votic_ai_credits_100"]);
  });
});

test("each answered document question is charged once; failures and fallbacks are free", async () => {
  let mode = "ok";
  const ai = async () => mode === "ok" ? provider(document_answer) : mode === "rejected" ? provider({ error: { code: "bad" } }, 400) : provider({}, 500);
  await with_server({ ai }, async ({ post }) => {
    const first = await post("/api/help", { question: "What changed?", document });
    assert.equal((await first.json()).mode, "document-ai");
    assert.equal((await ai_usage(post)).body.monthly.used, 1);
    assert.equal((await ai_usage(post)).body.monthly.percentRemaining, 90);
    for (mode of ["rejected", "server-error"]) {
      const failed = await (await post("/api/help", { question: "Again?", document })).json();
      assert.equal(failed.mode, "built-in");
    }
    assert.equal((await ai_usage(post)).body.monthly.used, 1, "no result, no charge");
  });
});

test("exhausted monthly usage is refused before any AI call, with the renewal date; built-in help stays free", async () => {
  let calls = 0;
  await with_server({ env: { VOTIC_MONTHLY_CREDITS: "3" }, ai: async () => { calls += 1; return provider(document_answer); } }, async ({ post }) => {
    assert.equal((await post("/api/help", { question: "One?", document })).status, 200);
    assert.equal((await post("/api/help", { question: "Two?", document })).status, 200);
    let usage_now = (await ai_usage(post)).body.monthly;
    assert.deepEqual([usage_now.used, usage_now.percentRemaining], [2, 33]);
    // One credit left covers a help question; after that AI requests are refused and help is built in, free.
    assert.equal((await (await post("/api/help", { question: "How do I import?" })).json()).mode, "ai");
    const refused = await post("/api/help", { question: "Three?", document });
    assert.equal(refused.status, 429);
    assert.deepEqual(await refused.json(), { error: "You've used this month's AI allowance.", code: "AI_CREDITS_EXHAUSTED", resetsAt: period.expires_date });
    usage_now = (await ai_usage(post)).body.monthly;
    assert.deepEqual([usage_now.used, usage_now.percentRemaining], [3, 0]);
    const free = await post("/api/help", { question: "How do I import?" });
    assert.equal(free.status, 200);
    assert.equal((await free.json()).mode, "built-in");
    assert.equal(calls, 3);
    assert.equal((await ai_usage(post)).body.monthly.percentRemaining, 0);
  });
});

test("concurrent questions can't overspend the allowance", async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let calls = 0;
  await with_server({ env: { VOTIC_MONTHLY_CREDITS: "2", VOTIC_AI_USER_CONCURRENCY: "10" }, ai: async () => { calls += 1; await gate; return provider(document_answer); } }, async ({ post }) => {
    const requests = Array.from({ length: 5 }, (_, i) => post("/api/help", { question: `Q${i}?`, document }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    release();
    const statuses = (await Promise.all(requests)).map((response) => response.status).sort();
    assert.deepEqual(statuses, [200, 200, 429, 429, 429]);
    assert.equal(calls, 2);
    assert.equal((await ai_usage(post)).body.monthly.remaining, 0);
  });
});

test("purchased credits are spent after the monthly allowance and refunds are honored", async () => {
  const dir = mkdtempSync(join(tmpdir(), "votic-usage-"));
  const secret = "a-very-long-random-webhook-secret-123";
  const env = { VOTIC_AI_USAGE_DB: join(dir, "ledger.sqlite"), VOTIC_CREDIT_PRODUCTS_JSON: '{"votic_ai_credits_100":100}', REVENUECAT_WEBHOOK_SECRET: secret, VOTIC_MONTHLY_CREDITS: "1" };
  const event = { id: "evt-1", type: "NON_RENEWING_PURCHASE", app_user_id: "plus-user", transaction_id: "tx-1", product_id: "votic_ai_credits_100", environment: "PRODUCTION" };
  try {
    await with_server({ env, ai: async () => provider(document_answer) }, async ({ post, base }) => {
      const webhook = (body) => fetch(base + "/api/revenuecat-webhook", { method: "POST", headers: { Authorization: secret, "Content-Type": "application/json" }, body: JSON.stringify({ event: body }) });
      assert.equal((await post("/api/help", { question: "One?", document })).status, 200);
      assert.equal((await post("/api/help", { question: "Two?", document })).status, 429);
      assert.equal((await webhook(event)).status, 200);
      assert.equal((await webhook(event)).status, 200, "a repeated webhook is acknowledged");
      let usage_now = (await ai_usage(post)).body;
      assert.deepEqual([usage_now.monthly.percentRemaining, usage_now.purchased.remaining, usage_now.purchaseProducts], [0, 100, ["votic_ai_credits_100"]]);
      assert.equal((await post("/api/help", { question: "Two?", document })).status, 200);
      usage_now = (await ai_usage(post)).body;
      assert.deepEqual([usage_now.monthly.used, usage_now.purchased.remaining], [1, 99]);
      assert.equal((await webhook({ ...event, id: "evt-2", type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT", event_timestamp_ms: 2000 })).status, 200);
      assert.equal((await ai_usage(post)).body.purchased.remaining, 0);
      assert.equal((await post("/api/help", { question: "Three?", document })).status, 429);
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("camera scans are charged per result; a failed or unreadable scan is not", async () => {
  const photo = Buffer.alloc(2000); photo.set([255, 216, 255]);
  let fail = false, blank = false;
  await with_server({ ai: async () => fail ? provider({}, 503) : provider(answer(blank ? "" : "Page text")) }, async ({ base, post }) => {
    const scan = () => fetch(base + "/api/scan", { method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Votic-Filename": "page.jpg" }, body: photo });
    assert.equal((await scan()).status, 200);
    assert.equal((await ai_usage(post)).body.monthly.used, 3);
    fail = true;
    assert.equal((await scan()).status, 503);
    assert.equal((await ai_usage(post)).body.monthly.used, 3);
    fail = false; blank = true;
    assert.equal((await scan()).status, 400, "no readable text");
    assert.equal((await ai_usage(post)).body.monthly.used, 3, "a page with no readable text is not charged");
  });
});

test("sending the same photo or scanned PDF again after its text got lost is not charged twice", async () => {
  const photo = Buffer.alloc(2000); photo.set([255, 216, 255]);
  const other = Buffer.from(photo); other[1999] = 1;
  await with_server({ revenue_cat: async () => ({ ok: true, json: async () => customer(null) }), ai: async () => provider(answer("Page text")) }, async ({ base, post }) => {
    const scan = async (body, reference) => {
      const reply = await fetch(base + "/api/scan", { method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Votic-Filename": "page.jpg", ...(reference ? { "X-Votic-Request-Id": reference } : {}) }, body });
      await reply.arrayBuffer();
      return reply.status;
    };
    const used = async () => { const { monthly, freeScans } = (await ai_usage(post)).body; return [monthly.used, freeScans.remaining]; };
    const reference = "385f132e-8dc1-4b88-aa08-48c586d508d3";
    assert.equal(await scan(photo, "short"), 400);
    assert.equal(await scan(photo, reference), 200);
    assert.deepEqual(await used(), [3, 2]);
    assert.equal(await scan(photo, reference), 200);
    assert.deepEqual(await used(), [3, 2], "neither credits nor a Free page are used twice");
    assert.equal(await scan(other, reference), 200);
    assert.deepEqual(await used(), [6, 1], "another photo is charged, whatever reference it carries");
    assert.equal(await scan(photo), 200);
    assert.deepEqual(await used(), [9, 0], "an app that sends no reference works as before");
  });
  const extract_document = async () => { throw Object.assign(new Error("scanned pdf"), { code: "PDF_OCR_REQUIRED" }); };
  await with_server({ env: { VOTIC_MONTHLY_CREDITS: "500" }, extract_document, ai: async () => provider(answer("Scanned words")) }, async ({ base, post }) => {
    const pdf = Buffer.from("%PDF-1.4\nscan");
    const extract = async (reference) => {
      const reply = await fetch(base + "/api/extract", { method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Votic-Filename": "scan.pdf", "X-Votic-Request-Id": reference }, body: pdf });
      await reply.arrayBuffer();
      assert.equal(reply.status, 200);
      return (await ai_usage(post)).body.monthly.used;
    };
    const once = await extract("385f132e-8dc1-4b88-aa08-48c586d508d3");
    assert.ok(once > 0);
    assert.equal(await extract("385f132e-8dc1-4b88-aa08-48c586d508d3"), once);
    assert.equal(await extract("c87b65f9-aae1-4390-a5d3-320c15a615b8"), once * 2);
  });
});

test("account deletion leaves no credit balance for the account", async () => {
  const store = create_usage_store(base_env);
  try {
    await with_server({ store, ai: async () => provider(document_answer) }, async ({ post }) => {
      assert.equal((await post("/api/help", { question: "One?", document })).status, 200);
    });
    assert.equal(store.credits.records("plus-user").length, 1);
    store.begin_account_deletion("plus-user");
    assert.deepEqual(store.credits.records("plus-user"), []);
    await with_server({ store }, async ({ post }) => assert.equal((await post("/api/ai-usage")).status, 403));
  } finally { store.close(); }
});

test("annual subscribers see this month's allowance and its monthly reset, not the yearly renewal", async () => {
  // A yearly subscription that is part-way through today, whatever the date is.
  const now = Date.now(), bought = new Date(now - 100 * 86400_000);
  bought.setUTCHours(10, 0, 0, 0);
  const annual = { purchase_date: bought.toISOString(), expires_date: new Date(add_months(bought.getTime(), 12)).toISOString() };
  await with_server({ revenue_cat: async () => ({ ok: true, json: async () => customer(annual) }), ai: async () => provider(document_answer) }, async ({ post }) => {
    assert.equal((await post("/api/help", { question: "One?", document })).status, 200);
    const { monthly } = (await ai_usage(post)).body;
    assert.deepEqual([monthly.allowance, monthly.used], [10, 1]);
    const start = Date.parse(monthly.periodStart), end = Date.parse(monthly.periodEnd);
    assert.ok(start <= now && now < end, "the current monthly cycle");
    assert.ok(end - start <= 31 * 86400_000, "one month, not the whole year");
    assert.notEqual(monthly.resetsAt, annual.expires_date);
    assert.equal(new Date(start).getUTCHours(), 10, "anchored on the subscription start");
  });
});

test("an expired or refunded annual subscription moves to the Free allowance", async () => {
  // RevenueCat removes the entitlement on refund; expiry passes the end date. Each state is a fresh server so
  // the one-minute confirmed-subscriber cache can't carry the earlier answer over.
  for (const entitlement of [null, { purchase_date: "2025-01-31T10:00:00Z", expires_date: "2026-01-31T10:00:00Z" }]) {
    let calls = 0;
    await with_server({ revenue_cat: async () => ({ ok: true, json: async () => customer(entitlement) }), ai: async () => { calls += 1; return provider(document_answer); } }, async ({ post }) => {
      const usage = (await ai_usage(post)).body;
      assert.equal(usage.plan.name, "Votic Free");
      assert.equal(usage.monthly.allowance, 75);
      assert.equal((await post("/api/help", { question: "Q?", document })).status, 200);
      assert.equal((await ai_usage(post)).body.monthly.used, 1);
    });
    assert.equal(calls, 1);
  }
});

test("Free dedicated summaries have a five-per-month limit", async () => {
  let calls = 0;
  await with_server({ revenue_cat: async () => ({ ok: true, json: async () => customer(null) }), ai: async (_url, init) => {
    calls++;
    const body = JSON.parse(init.body);
    return provider(body.input?.some?.(m => Array.isArray(m.content) && m.content.some?.(c => c.type === "input_image")) ? answer("Page text") : document_answer);
  } }, async ({ base, post }) => {
    for (let i = 0; i < 5; i++) assert.equal((await post("/api/help", { question: "Summarize", document, feature: "summary" })).status, 200);
    const blocked = await post("/api/help", { question: "Summarize", document, feature: "summary" });
    assert.equal(blocked.status, 429);
    assert.equal((await blocked.json()).code, "FREE_SUMMARIES_EXHAUSTED");
    assert.equal(calls, 5, "the sixth summary never calls the provider");
  });
});

test("Free accounts cannot send a scanned PDF to paid OCR", async () => {
  let calls = 0;
  const extract_document = async () => { const error = new Error("scanned pdf"); error.code = "PDF_OCR_REQUIRED"; throw error; };
  await with_server({ revenue_cat: async () => ({ ok: true, json: async () => customer(null) }), extract_document, ai: async () => { calls++; return provider(answer("text")); } }, async ({ base }) => {
    const response = await fetch(base + "/api/extract", { method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Votic-Filename": "scan.pdf" }, body: Buffer.from("%PDF-1.4\nscan") });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "FREE_PDF_PLUS_REQUIRED");
    assert.equal(calls, 0);
  });
});

test("Free camera scanning blocks the fourth readable page before provider work", async () => {
  let calls = 0;
  const photo = Buffer.alloc(2000); photo.set([255, 216, 255]);
  await with_server({ revenue_cat: async () => ({ ok: true, json: async () => customer(null) }), ai: async () => { calls++; return provider(answer("Page text")); } }, async ({ base, post }) => {
    const scan = () => fetch(base + "/api/scan", { method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Votic-Filename": "page.jpg" }, body: photo });
    for (let i = 0; i < 3; i++) assert.equal((await scan()).status, 200);
    assert.deepEqual((await ai_usage(post)).body.freeScans, { limit: 3, remaining: 0 });
    const response = await scan();
    assert.equal(response.status, 429);
    assert.equal((await response.json()).code, "FREE_SCANS_EXHAUSTED");
    assert.equal(calls, 3);
    assert.equal((await ai_usage(post)).body.monthly.used, 9);
  });
});

test("a retry sent while the first request is still being answered says so, and is charged once", async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let asked;
  const started = new Promise((resolve) => { asked = resolve; });
  await with_server({ env: { VOTIC_AI_USER_CONCURRENCY: "10" }, ai: async () => { asked(); await gate; return provider(document_answer); } }, async ({ post }) => {
    const input = { question: "Summary", document, feature: "summary", requestId: "385f132e-8dc1-4b88-aa08-48c586d508d3" };
    const first = post("/api/help", input);
    await started;
    const early = await post("/api/help", input);
    assert.equal(early.status, 429);
    assert.equal((await early.json()).code, "AI_REQUEST_PENDING");
    release();
    assert.equal((await first).status, 200);
    const { used } = (await ai_usage(post)).body.monthly;
    assert.equal((await post("/api/help", input)).status, 200);
    assert.equal((await ai_usage(post)).body.monthly.used, used);
  });
});

test("concurrent Free summaries cannot exceed five reservations", async () => {
  let release, calls = 0;
  const gate = new Promise(resolve => { release = resolve; });
  await with_server({ env: { VOTIC_AI_USER_CONCURRENCY: "10" }, revenue_cat: async () => ({ ok: true, json: async () => customer(null) }), ai: async () => { calls++; await gate; return provider(document_answer); } }, async ({ post }) => {
    const requests = Array.from({ length: 7 }, (_, i) => post("/api/help", { question: `Summary ${i}`, document, feature: "summary" }));
    await new Promise(resolve => setTimeout(resolve, 100));
    release();
    const statuses = (await Promise.all(requests)).map(response => response.status).sort();
    assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429, 429]);
    assert.equal(calls, 5);
    assert.equal((await ai_usage(post)).body.monthly.used, 10);
  });
});

test("a retry refused before it reaches the provider doesn't use up a free retry", async () => {
  const input = { question: "What changed?", document, requestId: "385f132e-8dc1-4b88-aa08-48c586d508d3" };
  let calls = 0, refuse = false;
  const store = create_usage_store(base_env);
  const reserve = store.reserve;
  store.reserve = function (...call) {
    if (refuse) throw new AiLimitError("Too many AI requests. Please try again shortly.");
    return reserve.apply(this, call);
  };
  const ai = async () => { calls++; return provider(document_answer); };
  try {
    await with_server({ store, ai }, async ({ post }) => {
      const ask = async () => { const reply = await post("/api/help", input); await reply.arrayBuffer(); return reply.status; };
      const used = async () => (await ai_usage(post)).body.monthly.used;
      assert.equal(await ask(), 200);
      refuse = true;
      for (let attempt = 0; attempt < 4; attempt++) assert.equal(await ask(), 429);
      refuse = false;
      assert.equal(calls, 1);
      for (let retry = 0; retry < 3; retry++) {
        assert.equal(await ask(), 200);
        assert.equal(await used(), 1);
      }
      assert.equal(await ask(), 200);
      assert.equal(await used(), 2, "retries that reached the provider still count");
      assert.equal(calls, 5);
    });
  } finally { store.close(); }
});

test("retrying a completed Ask Votic request after restart uses the original credit charge", async () => {
  const folder = mkdtempSync(join(tmpdir(), "votic-ask-retry-"));
  const path = join(folder, "usage.sqlite");
  const input = { question: "What changed?", document, requestId: "385f132e-8dc1-4b88-aa08-48c586d508d3" };
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const store = create_usage_store(base_env, { path });
      try {
        await with_server({ store, ai: async () => provider(document_answer) }, async ({ post }) => {
          const reply = await post("/api/help", input);
          assert.equal(reply.status, 200);
          if (attempt === 0) await reply.arrayBuffer(); // The first result is lost to the caller.
          else assert.equal((await reply.json()).answer, "They improved.");
          assert.equal((await ai_usage(post)).body.monthly.used, 1);
          if (attempt === 1) {
            const next = await post("/api/help", { ...input, requestId: "c87b65f9-aae1-4390-a5d3-320c15a615b8" });
            assert.equal(next.status, 200);
            assert.equal((await ai_usage(post)).body.monthly.used, 2);
          }
        });
      } finally { store.close(); }
    }
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
