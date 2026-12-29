import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { create_credit_ledger, credit_cost, percent_remaining, CREDIT_HOLD_MS, FREE_RETRIES, MAX_USD_PER_CREDIT } from "../app_parts/ai_credits.js";
import { create_usage_store, AiLimitError } from "../app_parts/ai_usage.js";
import { create_credit_wallet } from "../app_parts/credit_wallet.js";

const clock = (start) => { let time = Date.parse(start); const now = () => new Date(time); now.set = (value) => { time = Date.parse(value); }; now.add = (ms) => { time += ms; }; return now; };
const subscriber = (periodStart, periodEnd) => ({ allowed: true, productId: "plus", store: "play_store", periodStart, periodEnd });
const ledger = (now) => create_credit_ledger(new DatabaseSync(":memory:"), { now });
const purchase = (db, uid, transaction, credits, revoked = 0) => db.prepare("INSERT INTO credit_grants(event_id,uid,transaction_id,product_id,credits,created_at,revoked) VALUES(?,?,?,?,?,?,?)")
  .run(`evt-${transaction}`, uid, transaction, "credits", credits, new Date().toISOString(), revoked);
const exhausted = (error) => error instanceof AiLimitError && error.code === "AI_CREDITS_EXHAUSTED" && error.status === 429;

test("free and Plus transitions preserve spent credits and change the allowance without a second grant", () => {
  const now = clock("2026-11-05T00:00:00Z"), credits = ledger(now);
  const free = credits.period("u", {}, 100, { free: true });
  credits.reserve({ uid: "u", request_id: "free-use", feature: "help", credits: 40, period: free });
  credits.charge("free-use");
  const plus = credits.period("u", subscriber("2026-11-05T00:00:00Z", "2026-12-05T00:00:00Z"), 1000);
  assert.equal(credits.summary("u", plus).remaining, 960);
  const downgraded = credits.period("u", {}, 100, { free: true });
  assert.equal(credits.summary("u", downgraded).remaining, 60);
  credits.reserve({ uid: "u", request_id: "remaining", feature: "help", credits: 60, period: downgraded });
  credits.charge("remaining");
  assert.throws(() => credits.reserve({ uid: "u", request_id: "excess", feature: "help", credits: 1, period: downgraded }), exhausted);
});

test("a paid 75-credit plan is not mistaken for Free when its configuration changes", () => {
  const now = clock("2026-11-05T00:00:00Z"), credits = ledger(now);
  const profile = subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z");
  assert.equal(credits.period("u", profile, 75).allowance, 75);
  assert.equal(credits.period("u", profile, 1000).allowance, 75);
});

test("a Free month that started at 100 credits keeps them until it ends; new Free months get 75", () => {
  const now = clock("2026-11-05T00:00:00Z"), credits = ledger(now);
  const old = credits.period("u", {}, 100, { free: true });
  credits.reserve({ uid: "u", request_id: "spent-old", feature: "help", credits: 60, period: old });
  credits.charge("spent-old");
  const current = credits.period("u", {}, 75, { free: true });
  assert.equal(current.allowance, 100, "no credits are taken away partway through a month");
  assert.equal(credits.summary("u", current).remaining, 40);
  const plus = credits.period("u", subscriber("2026-11-05T00:00:00Z", "2026-12-05T00:00:00Z"), 1000);
  assert.equal(credits.summary("u", plus).remaining, 940);
  const free = credits.period("u", {}, 75, { free: true });
  assert.equal(credits.summary("u", free).remaining, 15, "leaving Plus lands on the current Free allowance");
  credits.reserve({ uid: "u", request_id: "fill-free", feature: "help", credits: 15, period: free });
  credits.charge("fill-free");
  assert.throws(() => credits.reserve({ uid: "u", request_id: "over-free", feature: "help", credits: 1, period: free }), exhausted);
  now.set("2026-12-01T00:00:00Z");
  const december = credits.period("u", {}, 75, { free: true });
  assert.equal(december.allowance, 75);
  assert.equal(credits.summary("u", december).remaining, 75);
});

test("a legacy Free row without the plan marker is recognised and keeps its 100 credits this month", () => {
  const now = clock("2026-11-05T00:00:00Z");
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE credit_periods (uid TEXT NOT NULL, period_start TEXT NOT NULL, period_end TEXT NOT NULL,
    allowance INTEGER NOT NULL, verified INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, PRIMARY KEY (uid, period_start))`);
  db.prepare("INSERT INTO credit_periods VALUES(?,?,?,?,?,?)").run("u", "2026-11-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z", 100, 0, now().toISOString());
  const credits = create_credit_ledger(db, { now });
  assert.equal(credits.period("u", {}, 75, { free: true }).allowance, 100);
  now.set("2026-12-01T00:00:00Z");
  assert.equal(credits.period("u", {}, 75, { free: true }).allowance, 75);
});

test("a Plus subscriber who moved to Free before the plan marker keeps that month's 100 credits", () => {
  // Before the plan marker, a mid-month move from Plus to Free reused the paid period's row (verified) and set it
  // to the old 100-credit Free allowance without clearing the verified flag.
  const now = clock("2026-11-10T00:00:00Z");
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE credit_periods (uid TEXT NOT NULL, period_start TEXT NOT NULL, period_end TEXT NOT NULL,
    allowance INTEGER NOT NULL, verified INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, PRIMARY KEY (uid, period_start))`);
  db.prepare("INSERT INTO credit_periods VALUES(?,?,?,?,?,?)").run("u", "2026-11-03T00:00:00.000Z", "2026-12-03T00:00:00.000Z", 100, 1, "2026-11-03T00:00:00.000Z");
  const credits = create_credit_ledger(db, { now });
  const free = credits.period("u", {}, 75, { free: true });
  assert.equal(free.allowance, 100, "no credits are taken away partway through the month");
  credits.reserve({ uid: "u", request_id: "spent", feature: "help", credits: 80, period: free });
  credits.charge("spent");
  assert.equal(credits.summary("u", credits.period("u", {}, 75, { free: true })).remaining, 20);
  // The next Free month starts on the current allowance.
  now.set("2026-12-01T00:00:00Z");
  assert.equal(credits.period("u", {}, 75, { free: true }).allowance, 75);
});

test("a current Plus period is never mistaken for a legacy Free month", () => {
  const now = clock("2026-11-10T00:00:00Z"), credits = ledger(now);
  const profile = subscriber("2026-11-03T00:00:00Z", "2026-12-03T00:00:00Z");
  assert.equal(credits.period("u", profile, 1000).allowance, 1000);
  assert.equal(credits.period("u", {}, 75, { free: true }).allowance, 75, "leaving Plus lands on the current Free allowance");
});

test("percent remaining rounds down, never exceeds 100 and never goes below 0", () => {
  assert.equal(percent_remaining(1000, 0), 100);
  assert.equal(percent_remaining(1000, 10), 99);
  assert.equal(percent_remaining(1000, 1), 99);
  assert.equal(percent_remaining(1000, 500), 50);
  assert.equal(percent_remaining(1000, 999), 0);
  assert.equal(percent_remaining(1000, 1000), 0);
  assert.equal(percent_remaining(1000, 1500), 0);
  assert.equal(percent_remaining(1000, -5), 100);
  assert.equal(percent_remaining(0, 0), null);
  assert.equal(percent_remaining(null, 0), null);
});

test("credit prices are fixed per action and chosen from request size before any AI work", () => {
  assert.equal(credit_cost("help"), 1);
  assert.equal(credit_cost("ask-votic", 20_000), 1);
  assert.equal(credit_cost("summary", 20_000), 2);
  assert.equal(credit_cost("catch-me-up", 100_000), 2);
  assert.equal(credit_cost("ask-votic", 100_001), 5);
  assert.equal(credit_cost("document-review", 400_000), 5);
  assert.equal(credit_cost("scan-ocr"), 3);
  assert.equal(credit_cost("pdf-ocr", 1_000_000), 10);
  assert.equal(credit_cost("pdf-ocr", 5_000_000), 20);
  assert.equal(credit_cost("pdf-ocr", 12_000_000), 30);
  assert.equal(credit_cost("ask-votic-transcription"), 1);
  assert.throws(() => credit_cost("unpriced-feature"));
});

test("a verified billing period is granted once, renewal starts a fresh allowance, stale or overlapping data does not", () => {
  const now = clock("2026-11-05T00:00:00Z"), credits = ledger(now);
  const first = credits.period("u", subscriber("2026-11-03T10:00:00Z", "2026-12-03T10:00:00Z"), 1000);
  assert.deepEqual(first, { start: "2026-11-03T10:00:00.000Z", end: "2026-12-03T10:00:00.000Z", allowance: 1000, verified: true });
  // Repeated verification of the same period is the same row, even if the configured allowance changes meanwhile.
  assert.deepEqual(credits.period("u", subscriber("2026-11-03T10:00:00Z", "2026-12-03T10:00:00Z"), 5000), first);
  credits.reserve({ uid: "u", request_id: "r1", feature: "help", credits: 600, period: first });
  credits.charge("r1");
  // A restart that overlaps the granted period (e.g. resubscribing mid-period) does not grant a second allowance.
  const overlap = credits.period("u", subscriber("2026-11-20T00:00:00Z", "2026-12-20T00:00:00Z"), 1000);
  assert.equal(overlap.start, first.start);
  assert.equal(overlap.end, "2026-12-20T00:00:00.000Z");
  assert.equal(credits.summary("u", overlap).used, 600);
  // Renewal on the billing anniversary (reported a little early) begins a new, unused allowance.
  now.set("2026-12-20T00:05:00Z");
  const renewed = credits.period("u", subscriber("2026-12-19T23:00:00Z", "2027-01-19T23:00:00Z"), 1000);
  assert.equal(renewed.start, "2026-12-19T23:00:00.000Z");
  assert.deepEqual(credits.summary("u", renewed), { allowance: 1000, used: 0, remaining: 1000, purchased: 0 });
  // A delayed, older profile can't move the account back into a previous period.
  assert.equal(credits.period("u", subscriber("2026-11-03T10:00:00Z", "2026-12-03T10:00:00Z"), 1000).start, renewed.start);
});

test("monthly credits do not roll over; a missing billing end resets on the calendar month", () => {
  const now = clock("2026-11-30T23:00:00Z"), credits = ledger(now);
  const november = credits.period("u", subscriber("2026-11-01T00:00:00Z", null), 1000);
  assert.deepEqual(november, { start: "2026-11-01T00:00:00.000Z", end: "2026-12-01T00:00:00.000Z", allowance: 1000, verified: false });
  credits.reserve({ uid: "u", request_id: "r1", feature: "help", credits: 100, period: november });
  credits.charge("r1");
  now.set("2026-12-01T00:00:00Z");
  const december = credits.period("u", subscriber(undefined, undefined), 1000);
  assert.equal(december.start, "2026-12-01T00:00:00.000Z");
  assert.equal(credits.summary("u", december).remaining, 1000, "unused November credits are not added");
});

test("reservations are idempotent per request, released holds are never charged, balances never go negative", () => {
  const now = clock("2026-11-05T00:00:00Z"), credits = ledger(now);
  const period = credits.period("u", subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), 10);
  assert.deepEqual(credits.reserve({ uid: "u", request_id: "same", feature: "help", credits: 4, period }), { request_id: "same", status: "reserved" });
  assert.deepEqual(credits.reserve({ uid: "u", request_id: "same", feature: "help", credits: 4, period }), { request_id: "same", status: "reserved" });
  assert.equal(credits.summary("u", period).used, 4, "a repeated request id is held once");
  credits.charge("same"); credits.charge("same");
  assert.equal(credits.summary("u", period).used, 4, "a repeated charge is a no-op");
  credits.reserve({ uid: "u", request_id: "failed", feature: "help", credits: 6, period });
  credits.release("failed"); credits.release("failed"); credits.charge("failed");
  assert.equal(credits.summary("u", period).used, 4, "a failed request is given back and can't be charged afterward");
  assert.throws(() => credits.reserve({ uid: "u", request_id: "too-much", feature: "help", credits: 7, period }), exhausted);
  assert.throws(() => credits.reserve({ uid: "other", request_id: "same", feature: "help", credits: 1, period }), /another account/);
  for (const credits_value of [0, -1, 1.5]) assert.throws(() => credits.reserve({ uid: "u", request_id: `bad${credits_value}`, feature: "help", credits: credits_value, period }), /Invalid credit cost/);
  credits.reserve({ uid: "u", request_id: "rest", feature: "help", credits: 6, period });
  credits.charge("rest");
  const summary = credits.summary("u", period);
  assert.deepEqual(summary, { allowance: 10, used: 10, remaining: 0, purchased: 0 });
  assert.equal(percent_remaining(summary.allowance, summary.used), 0);
});

test("an interrupted request's hold expires so its credits come back, without touching settled charges", () => {
  const now = clock("2026-11-05T00:00:00Z"), credits = ledger(now);
  const period = credits.period("u", subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), 10);
  credits.reserve({ uid: "u", request_id: "crashed", feature: "help", credits: 8, period });
  credits.reserve({ uid: "u", request_id: "done", feature: "help", credits: 2, period });
  credits.charge("done");
  assert.equal(credits.summary("u", period).remaining, 0);
  now.add(CREDIT_HOLD_MS + 1);
  assert.equal(credits.summary("u", period).remaining, 8);
  assert.deepEqual(credits.records("u").map((row) => [row.request_id, row.status]), [["crashed", "released"], ["done", "charged"]]);
});

test("purchased credits are spent only after monthly credits, survive renewal, and refunds stop them being spent", () => {
  const now = clock("2026-11-05T00:00:00Z"), db = new DatabaseSync(":memory:"), credits = create_credit_ledger(db, { now });
  const period = credits.period("u", subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), 10);
  purchase(db, "u", "tx-1", 20);
  purchase(db, "u", "tx-refunded", 500, 1);
  assert.equal(credits.summary("u", period).purchased, 20, "a refunded purchase is not spendable");
  credits.reserve({ uid: "u", request_id: "a", feature: "help", credits: 8, period }); credits.charge("a");
  assert.deepEqual(credits.summary("u", period), { allowance: 10, used: 8, remaining: 2, purchased: 20 });
  credits.reserve({ uid: "u", request_id: "b", feature: "help", credits: 5, period });
  const split = credits.records("u").at(-1);
  assert.deepEqual([split.subscription_credits, split.purchased_credits], [2, 3]);
  credits.release("b");
  assert.equal(credits.summary("u", period).purchased, 20, "a released hold returns purchased credits too");
  credits.reserve({ uid: "u", request_id: "c", feature: "help", credits: 5, period }); credits.charge("c");
  assert.deepEqual(credits.summary("u", period), { allowance: 10, used: 10, remaining: 0, purchased: 17 });
  // Renewal: fresh monthly credits, and the remaining purchase is still there.
  now.set("2026-12-01T00:10:00Z");
  const renewed = credits.period("u", subscriber("2026-12-01T00:00:00Z", "2027-01-01T00:00:00Z"), 10);
  assert.deepEqual(credits.summary("u", renewed), { allowance: 10, used: 0, remaining: 10, purchased: 17 });
  // Refund of the remaining purchase: never a negative balance, and nothing more to spend.
  db.prepare("UPDATE credit_grants SET revoked=1 WHERE transaction_id='tx-1'").run();
  assert.equal(credits.summary("u", renewed).purchased, 0);
  credits.reserve({ uid: "u", request_id: "d", feature: "help", credits: 10, period: renewed }); credits.charge("d");
  assert.throws(() => credits.reserve({ uid: "u", request_id: "e", feature: "help", credits: 1, period: renewed }), (error) => exhausted(error) && error.resetsAt === "2027-01-01T00:00:00.000Z" && error.purchased === false);
});

test("simultaneous requests from separate server processes can't spend the same credits twice", () => {
  const dir = mkdtempSync(join(tmpdir(), "votic-credits-"));
  const path = join(dir, "ledger.sqlite"), now = clock("2026-11-05T00:00:00Z");
  const workers = [0, 1, 2].map(() => { const db = new DatabaseSync(path); db.exec("PRAGMA busy_timeout=5000"); return { db, credits: create_credit_ledger(db, { now }) }; });
  try {
    const period = workers[0].credits.period("u", subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), 10);
    let granted = 0, refused = 0;
    for (let i = 0; i < 12; i += 1) {
      try { workers[i % 3].credits.reserve({ uid: "u", request_id: `r${i}`, feature: "help", credits: 2, period }); granted += 1; }
      catch (error) { assert.ok(exhausted(error)); refused += 1; }
    }
    assert.deepEqual({ granted, refused }, { granted: 5, refused: 7 });
    assert.equal(workers[2].credits.summary("u", period).remaining, 0);
  } finally { for (const worker of workers) worker.db.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("provider safeguards follow the credits actually spent, with the configured limits as a floor", () => {
  const now = clock("2026-11-05T00:00:00Z"), credits = ledger(now);
  const period = credits.period("u", subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), 1000);
  const floor = { monthlyTokens: 2_000_000, monthlyBudgetUsd: 5 };
  assert.deepEqual(credits.safeguards("u", floor), floor);
  credits.reserve({ uid: "u", request_id: "big", feature: "help", credits: 1000, period });
  assert.deepEqual(credits.safeguards("u", floor), { monthlyTokens: 40_000_000, monthlyBudgetUsd: 1000 * MAX_USD_PER_CREDIT });
  credits.release("big");
  assert.deepEqual(credits.safeguards("u", floor), floor);
});

test("account deletion removes the account's credit history and later purchases for it are not credited", () => {
  const dir = mkdtempSync(join(tmpdir(), "votic-credits-"));
  const env = { VOTIC_AI_USAGE_DB: join(dir, "ledger.sqlite"), VOTIC_CREDIT_PRODUCTS_JSON: '{"credits_500":500}' };
  const store = create_usage_store(env), wallet = create_credit_wallet(env);
  try {
    const event = { id: "evt-1", type: "NON_RENEWING_PURCHASE", app_user_id: "gone", transaction_id: "tx-1", product_id: "credits_500", environment: "PRODUCTION" };
    wallet.grant(event);
    const period = store.credits.period("gone", subscriber("2026-11-01T00:00:00Z", "2099-12-01T00:00:00Z"), 1000);
    store.credits.reserve({ uid: "gone", request_id: "r1", feature: "help", credits: 1001, period });
    store.credits.charge("r1");
    wallet.refund({ ...event, id: "refund", type: "CANCELLATION", event_timestamp_ms: 2000 });
    store.begin_account_deletion("gone");
    assert.equal(wallet.refund({ ...event, id: "reversal", type: "REFUND_REVERSED", event_timestamp_ms: 3000 }).processed, false);
    assert.deepEqual(store.credits.records("gone"), []);
    assert.equal(wallet.balance("gone"), 0);
    assert.equal(wallet.grant({ ...event, id: "evt-2", transaction_id: "tx-2" }).processed, false);
    assert.equal(wallet.balance("gone"), 0);
  } finally { wallet.close(); store.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("a lost answer is retried without a new charge three times, then charged like a new question, also after a restart", () => {
  const now = clock("2026-11-05T00:00:00Z"), db = new DatabaseSync(":memory:");
  let credits = create_credit_ledger(db, { now });
  const period = credits.period("u", subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), 1000);
  const ask = (request_id, retry_key = "same", uid = "u") => credits.reserve({ uid, request_id, feature: "help", credits: 5, period, retry_key }).status;
  const used = () => credits.summary("u", period).used;
  assert.equal(ask("first"), "reserved");
  assert.throws(() => ask("too-soon"), (error) => error instanceof AiLimitError && error.code === "AI_REQUEST_PENDING" && /still being prepared/.test(error.message));
  credits.release("first");
  assert.equal(ask("second"), "reserved", "a released question is held again");
  credits.charge("second");
  assert.equal(FREE_RETRIES, 3);
  for (let retry = 1; retry <= FREE_RETRIES; retry++) {
    credits = create_credit_ledger(db, { now });
    assert.equal(ask(`free-${retry}`), "charged");
    assert.equal(used(), 5);
  }
  assert.equal(ask("paid-again"), "reserved");
  credits.charge("paid-again");
  assert.equal(used(), 10);
  assert.equal(ask("paid-once-more"), "reserved", "a new charge does not bring new free retries");
  credits.charge("paid-once-more");
  assert.equal(ask("other-question", "other"), "reserved");
  assert.equal(ask("other-person", "same", "v"), "reserved");
  assert.equal(ask("no-key-1", null), "reserved");
  assert.equal(ask("no-key-2", null), "reserved");
  assert.equal(used(), 30);
});

test("a free retry given back can be used again, but never adds more than three", () => {
  const now = clock("2026-11-05T00:00:00Z"), credits = ledger(now);
  const period = credits.period("u", subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), 1000);
  const ask = (request_id) => credits.reserve({ uid: "u", request_id, feature: "help", credits: 1, period, retry_key: "same" });
  assert.equal(ask("first").retry_of, undefined);
  credits.charge("first");
  credits.restore_retry("first");
  assert.equal(ask("refused").retry_of, "first");
  credits.restore_retry("first");
  for (let retry = 1; retry <= FREE_RETRIES; retry++) assert.equal(ask(`free-${retry}`).status, "charged");
  assert.equal(ask("paid").status, "reserved");
});

test("a retry after a crash waits for the lost hold to expire", () => {
  const now = clock("2026-11-05T00:00:00Z"), credits = ledger(now);
  const period = credits.period("u", subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), 1000);
  const ask = (request_id) => credits.reserve({ uid: "u", request_id, feature: "help", credits: 1, period, retry_key: "same" }).status;
  ask("crashed");
  now.add(CREDIT_HOLD_MS + 1);
  assert.equal(ask("again"), "reserved");
  assert.equal(credits.summary("u", period).used, 1);
});

test("a ledger from before retries keeps its charges and accepts retries", () => {
  const now = clock("2026-11-05T00:00:00Z"), db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE credit_charges (request_id TEXT PRIMARY KEY, uid TEXT NOT NULL, feature TEXT NOT NULL, period_start TEXT NOT NULL,
    subscription_credits INTEGER NOT NULL, purchased_credits INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, settled_at TEXT)`);
  db.prepare("INSERT INTO credit_charges VALUES(?,?,?,?,?,?,?,?,?)").run("old", "u", "help", "2026-11-01T00:00:00.000Z", 7, 0, "charged", now().toISOString(), null);
  const credits = create_credit_ledger(db, { now });
  const period = credits.period("u", subscriber("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), 1000);
  const ask = (request_id) => credits.reserve({ uid: "u", request_id, feature: "help", credits: 1, period, retry_key: "same" }).status;
  assert.equal(ask("new"), "reserved");
  credits.charge("new");
  assert.equal(ask("retry"), "charged");
  assert.equal(credits.summary("u", period).used, 8);
});

test("the monthly feature count holds one account's active and charged operations of this month only", () => {
  const now = clock("2026-10-31T12:00:00Z"), credits = ledger(now);
  const period = credits.period("u", {}, 100);
  const use = (request_id, feature, uid = "u") => credits.reserve({ uid, request_id, feature, credits: 1, period });
  use("last-month", "scan-ocr");
  credits.charge("last-month");
  now.set("2026-11-05T00:00:00Z");
  use("crashed", "scan-ocr");
  now.add(CREDIT_HOLD_MS + 1);
  use("charged", "scan-ocr");
  credits.charge("charged");
  use("active", "summary");
  use("released", "scan-ocr");
  credits.release("released");
  use("other-feature", "help");
  use("other-person", "scan-ocr", "v");
  assert.equal(credits.monthly_feature_count("u", ["scan-ocr", "summary"]), 2);
  assert.equal(credits.monthly_feature_count("u", ["scan-ocr"]), 1);
  assert.equal(credits.monthly_feature_count("u", ["pdf-ocr"]), 0);
});

test("monthly cycles count from the anchor and clamp to the month's last day, including leap years", async () => {
  const { add_months } = await import("../app_parts/ai_credits.js");
  const at = (value, months) => new Date(add_months(Date.parse(value), months)).toISOString();
  assert.equal(at("2026-01-31T10:00:00Z", 1), "2026-02-28T10:00:00.000Z");
  assert.equal(at("2026-01-31T10:00:00Z", 2), "2026-03-31T10:00:00.000Z", "a short month doesn't shift later cycles");
  assert.equal(at("2028-01-31T10:00:00Z", 1), "2028-02-29T10:00:00.000Z");
  assert.equal(at("2028-02-29T00:00:00Z", 12), "2029-02-28T00:00:00.000Z");
  assert.equal(at("2026-12-15T00:00:00Z", 1), "2027-01-15T00:00:00.000Z");
});

test("an annual subscriber gets 1,000 credits each month, never 12,000 at once, and unused credits don't roll over", () => {
  const now = clock("2026-01-31T12:00:00Z"), credits = ledger(now);
  const annual = subscriber("2026-01-31T10:00:00Z", "2027-01-31T10:00:00Z");
  const january = credits.period("u", annual, 1000);
  assert.deepEqual(january, { start: "2026-01-31T10:00:00.000Z", end: "2026-02-28T10:00:00.000Z", allowance: 1000, verified: true });
  assert.throws(() => credits.reserve({ uid: "u", request_id: "too-much", feature: "help", credits: 1001, period: january }), exhausted);
  credits.reserve({ uid: "u", request_id: "jan", feature: "help", credits: 100, period: january }); credits.charge("jan");
  // February's cycle starts on the 28th (no February 31st) and is a fresh 1,000, not 1,900.
  now.set("2026-02-28T10:00:00Z");
  const february = credits.period("u", annual, 1000);
  assert.deepEqual([february.start, february.end], ["2026-02-28T10:00:00.000Z", "2026-03-31T10:00:00.000Z"]);
  assert.deepEqual(credits.summary("u", february), { allowance: 1000, used: 0, remaining: 1000, purchased: 0 });
  // Repeated checks within the cycle never grant it twice.
  now.set("2026-03-30T23:00:00Z");
  assert.equal(credits.period("u", annual, 1000).start, february.start);
  // The last monthly cycle ends with the annual term; billing grace keeps it, with no extra allowance.
  now.set("2027-01-05T00:00:00Z");
  assert.deepEqual(credits.period("u", annual, 1000).end, "2027-01-31T10:00:00.000Z");
  now.set("2027-02-03T00:00:00Z");
  assert.equal(credits.period("u", annual, 1000).start, "2026-12-31T10:00:00.000Z");
  assert.equal(credits.records("u").length, 1);
});

test("a leap-day annual subscription renews monthly on the 29th, or the month's last day", () => {
  const now = clock("2028-02-29T09:00:00Z"), credits = ledger(now);
  const annual = subscriber("2028-02-29T08:00:00Z", "2029-02-28T08:00:00Z");
  assert.equal(credits.period("u", annual, 1000).end, "2028-03-29T08:00:00.000Z");
  now.set("2029-02-01T00:00:00Z");
  assert.deepEqual(Object.values(credits.period("u", annual, 1000)).slice(0, 2), ["2029-01-29T08:00:00.000Z", "2029-02-28T08:00:00.000Z"]);
});

test("purchased credits survive an annual plan's monthly resets", () => {
  const now = clock("2026-03-10T00:00:00Z"), db = new DatabaseSync(":memory:"), credits = create_credit_ledger(db, { now });
  const annual = subscriber("2026-03-01T00:00:00Z", "2027-03-01T00:00:00Z");
  purchase(db, "u", "tx-1", 50);
  const march = credits.period("u", annual, 10);
  credits.reserve({ uid: "u", request_id: "a", feature: "help", credits: 15, period: march }); credits.charge("a");
  now.set("2026-04-01T00:00:00Z");
  assert.deepEqual(credits.summary("u", credits.period("u", annual, 10)), { allowance: 10, used: 0, remaining: 10, purchased: 45 });
});

test("switching billing periods mid-cycle never grants a second allowance", () => {
  const now = clock("2026-05-10T00:00:00Z"), credits = ledger(now);
  // Monthly subscriber uses 700 of May's credits, then switches to annual on May 20.
  const may = credits.period("u", subscriber("2026-05-01T00:00:00Z", "2026-06-01T00:00:00Z"), 1000);
  credits.reserve({ uid: "u", request_id: "may", feature: "help", credits: 700, period: may }); credits.charge("may");
  now.set("2026-05-20T00:00:00Z");
  const annual = subscriber("2026-05-20T00:00:00Z", "2027-05-20T00:00:00Z");
  const switched = credits.period("u", annual, 1000);
  assert.equal(switched.start, may.start, "the switch stays in the cycle already granted");
  assert.equal(switched.end, "2026-06-20T00:00:00.000Z", "and runs until the annual plan's first monthly anniversary");
  assert.equal(credits.summary("u", switched).remaining, 300);
  now.set("2026-06-20T00:00:00Z");
  assert.equal(credits.summary("u", credits.period("u", annual, 1000)).remaining, 1000);
  // Annual -> monthly switch that takes effect when the annual term ends starts one new monthly period.
  now.set("2027-05-20T00:05:00Z");
  const monthly = subscriber("2027-05-20T00:00:00Z", "2027-06-20T00:00:00Z");
  assert.equal(credits.period("u", monthly, 1000).start, "2027-05-20T00:00:00.000Z");
  assert.equal(credits.period("u", monthly, 1000).start, "2027-05-20T00:00:00.000Z");
});

test("Free monthly feature caps count reservations atomically, release failures, and reset in UTC", () => {
  const now = clock("2026-11-10T00:00:00Z"), credits = ledger(now);
  const period = credits.period("free", {}, 100);
  const cap = { features: ["summary", "catch-me-up", "document-review"], maximum: 5, code: "FREE_SUMMARIES_EXHAUSTED", message: "Summary limit" };
  for (let i = 0; i < 5; i++) credits.reserve({ uid: "free", request_id: `summary-${i}`, feature: "summary", credits: 2, period, freeLimit: cap });
  assert.throws(() => credits.reserve({ uid: "free", request_id: "sixth", feature: "summary", credits: 2, period, freeLimit: cap }), e => e.code === cap.code);
  credits.release("summary-0");
  credits.reserve({ uid: "free", request_id: "retry", feature: "summary", credits: 2, period, freeLimit: cap });
  credits.charge("retry");
  now.set("2026-12-01T00:00:00Z");
  const next = credits.period("free", {}, 100);
  credits.reserve({ uid: "free", request_id: "next-month", feature: "summary", credits: 2, period: next, freeLimit: cap });
});

test("Free credits reset on the UTC month after Plus ends mid-cycle", () => {
  const now = clock("2026-11-20T00:00:00Z"), credits = ledger(now);
  const paid = credits.period("u", subscriber("2026-11-15T00:00:00Z", "2026-12-15T00:00:00Z"), 1000);
  credits.reserve({ uid: "u", request_id: "paid-spend", feature: "help", credits: 10, period: paid });
  credits.charge("paid-spend");
  now.set("2026-11-25T00:00:00Z");
  const free = credits.period("u", {}, 100, { free: true });
  assert.equal(free.end, "2026-12-01T00:00:00.000Z");
  assert.equal(free.verified, false);
  assert.equal(credits.summary("u", free).remaining, 90);
  now.set("2026-12-01T00:00:00Z");
  const december = credits.period("u", {}, 100, { free: true });
  assert.equal(december.start, "2026-12-01T00:00:00.000Z");
  assert.equal(december.end, "2027-01-01T00:00:00.000Z");
  assert.equal(credits.summary("u", december).remaining, 100);
});

test("upgrading and returning to Free keeps usage and the Free month-end reset", () => {
  const now = clock("2026-11-02T00:00:00Z"), credits = ledger(now);
  const first = credits.period("u", {}, 100, { free: true });
  credits.reserve({ uid: "u", request_id: "used", feature: "help", credits: 20, period: first });
  credits.charge("used");
  now.set("2026-11-10T00:00:00Z");
  const plus = credits.period("u", subscriber("2026-11-10T00:00:00Z", "2026-12-10T00:00:00Z"), 1000);
  assert.equal(credits.summary("u", plus).remaining, 980);
  now.set("2026-11-20T00:00:00Z");
  const free = credits.period("u", {}, 100, { free: true });
  assert.equal(free.end, "2026-12-01T00:00:00.000Z");
  assert.equal(credits.summary("u", free).remaining, 80);
  now.set("2026-12-01T00:00:00Z");
  const next = credits.period("u", {}, 100, { free: true });
  assert.equal(credits.summary("u", next).remaining, 100);
});

test("parallel workers contend for the final credits without overspending or cross-account reuse", async () => {
  const { Worker } = await import("node:worker_threads");
  const dir = mkdtempSync(join(tmpdir(), "votic-credit-race-"));
  const path = join(dir, "ledger.sqlite");
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout=10000");
  const credits = create_credit_ledger(db);
  const period = credits.period("u", {}, 4, { free: true });
  const { SharedArrayBuffer, Atomics } = globalThis;
  const gate = new SharedArrayBuffer(4);
  const source = `
    const { parentPort, workerData } = require("node:worker_threads");
    (async () => {
      const { DatabaseSync } = await import("node:sqlite");
      const { create_credit_ledger } = await import(workerData.module);
      const db = new DatabaseSync(workerData.path); db.exec("PRAGMA busy_timeout=10000");
      const credits = create_credit_ledger(db);
      parentPort.postMessage("ready");
      Atomics.wait(new Int32Array(workerData.gate), 0, 0);
      try { credits.reserve({ uid: "u", request_id: workerData.id, feature: "help", credits: 2, period: workerData.period }); parentPort.postMessage("reserved"); }
      catch (error) { if (error.code === "AI_CREDITS_EXHAUSTED") parentPort.postMessage("exhausted"); else throw error; }
      finally { db.close(); }
    })().catch(error => { throw error; });`;
  const workers = [];
  try {
    let ready = 0;
    const outcomes = await Promise.all(Array.from({ length: 4 }, (_, index) => new Promise((resolve, reject) => {
      const worker = new Worker(source, { eval: true, workerData: { path, period, gate, id: `race-${index}`, module: new URL("../app_parts/ai_credits.js", import.meta.url).href } });
      workers.push(worker);
      worker.on("error", reject);
      worker.on("message", value => {
        if (value !== "ready") return resolve(value);
        if (++ready === 4) { Atomics.store(new Int32Array(gate), 0, 1); Atomics.notify(new Int32Array(gate), 0); }
      });
    })));
    assert.equal(outcomes.filter(value => value === "reserved").length, 2);
    assert.equal(outcomes.filter(value => value === "exhausted").length, 2);
    assert.equal(credits.summary("u", period).remaining, 0);
    credits.release("race-0"); // A failed request releases only its own reservation, if it won.
    assert.equal(credits.summary("u", period).remaining, outcomes[0] === "reserved" ? 2 : 0);
    assert.throws(() => credits.reserve({ uid: "another", request_id: outcomes[0] === "reserved" ? "race-0" : outcomes[1] === "reserved" ? "race-1" : "race-2", feature: "help", credits: 2, period }), /another account/);
  } finally { await Promise.all(workers.map(worker => worker.terminate())); db.close(); rmSync(dir, { recursive: true, force: true }); }
});
