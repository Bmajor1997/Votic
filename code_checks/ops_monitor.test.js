import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { create_usage_store } from "../app_parts/ai_usage.js";

const script = fileURLToPath(new URL("../security/ops-check.js", import.meta.url));
const monitor = path => spawnSync(process.execPath, [script], {
  encoding: "utf8", env: { ...process.env, VOTIC_AI_USAGE_DB: path }, timeout: 10_000,
});
test("operations monitor fails closed for a missing or invalid ledger without creating/replacing it", () => {
  const dir = mkdtempSync(join(tmpdir(), "votic-monitor-")), path = join(dir, "missing.sqlite");
  try {
    assert.notEqual(monitor(path).status, 0);
    assert.equal(existsSync(path), false);
    writeFileSync(path, "not a database");
    assert.notEqual(monitor(path).status, 0);
    assert.equal(readFileSync(path, "utf8"), "not a database");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("operations monitor exits nonzero on reported failures and outputs aggregate evidence only", () => {
  const dir = mkdtempSync(join(tmpdir(), "votic-monitor-")), path = join(dir, "live.sqlite");
  const store = create_usage_store({ VOTIC_AI_USAGE_DB: path });
  try {
    assert.equal(monitor(path).status, 0);
    store.record_report({ user_id: "private-account", reason: "other", answer: "Private document contents" });
    store.record_client_event("screen-render", 1);
    const result = monitor(path);
    assert.equal(result.status, 1);
    const { status, alerts } = JSON.parse(result.stdout);
    assert.equal(status.reports.open, 1);
    assert.ok(alerts.some(alert => alert.includes("screen failures")));
    assert.doesNotMatch(result.stdout, /private-account|Private document contents/);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});
test("operations monitor alerts on an old dashboard report until it is resolved, without showing its text", () => {
  const dir = mkdtempSync(join(tmpdir(), "votic-monitor-")), path = join(dir, "live.sqlite");
  const eight_days_ago = new Date(Date.now() - 8 * 86400000);
  const store = create_usage_store({ VOTIC_AI_USAGE_DB: path }, { now: () => eight_days_ago });
  try {
    store.feedback.create("private-account", { category: "bug", title: "An ordinary problem", description: "Not a report", requestId: "ordinary-problem-1234567" });
    assert.equal(monitor(path).status, 0);
    store.feedback.create("private-account", { category: "bug", title: "AI content report: Unsafe advice", description: "Private answer", requestId: "answer-report-12345678" });
    const result = monitor(path);
    assert.equal(result.status, 1);
    const { status, alerts } = JSON.parse(result.stdout);
    assert.equal(status.reports.open, 1);
    assert.ok(alerts.some((alert) => alert.includes("more than seven days")));
    assert.doesNotMatch(result.stdout, /private-account|Private answer/);
    const { id } = store.feedback.dashboard().bugs.find((bug) => bug.safety_flag);
    store.feedback.mutate({ action: "update", id, status: "Resolved" });
    assert.equal(monitor(path).status, 0);
    // The same answer reported again by someone else is an open concern again.
    store.feedback.create("another-account", { category: "bug", title: "AI content report: Unsafe advice", description: "Private answer", requestId: "answer-report-87654321" });
    assert.equal(store.feedback.dashboard().bugs[0].status, "Under Review");
    assert.equal(monitor(path).status, 1);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});
