import { test } from "node:test";
import assert from "node:assert/strict";
import policy from "../security/review-policy.cjs";
const bot = { id: 199175422, type: "Bot", login: "codex[bot]" };
const summary = (sha, findings = false, user = bot) => ({ id: 1, user, authentic: true, updated_at: "2026-11-22T12:00:00Z", body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: { commit_sha: sha, status: "completed", has_any_findings: findings } })} -->` });
test("review gate rejects stale, missing and spoofed reviews and unresolved threads", () => {
  const data = { head: "new", comments: [summary("new")], reviews: [], threads: [] };
  assert.equal(policy.evaluate_review(data).ready, true);
  for (const comments of [[], [summary("old")], [summary("new", false, { id: 1, type: "User" })]])
    assert.equal(policy.evaluate_review({ ...data, comments }).ready, false);
  assert.equal(policy.evaluate_review({ ...data, threads: [{ isResolved: false }] }).ready, false);
  const with_findings = { ...data, comments: [summary("new", true)], reviews: [{ user: bot, commit_id: "new", state: "COMMENTED" }], threads: [{ isResolved: true }] };
  assert.equal(policy.evaluate_review(with_findings).ready, false);
  assert.equal(policy.evaluate_review({ ...with_findings, reviews: [] }).ready, false);
  assert.equal(policy.evaluate_review({ ...with_findings, reviews: [{ user: bot, commit_id: "old", state: "COMMENTED" }] }).ready, false);
});

test("the trusted workflow runs the same policy covered by these tests", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../security/review-policy.cjs", import.meta.url), "utf8").replaceAll("\r\n", "\n").replace(/module\.exports = [^;]+;/, "").trim();
  const workflow = readFileSync(new URL("../.github/workflows/review-readiness.yml", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const inline = workflow.split("          script: |\n")[1].split("\n").map(line => line.slice(12)).join("\n");
  assert.ok(inline.includes(source));
  assert.doesNotMatch(workflow, /uses: actions\/checkout/);
  assert.doesNotMatch(workflow, /^  pull_request_target:/m);
  assert.match(workflow, /types: \[requested, completed\]/);
  assert.match(workflow, /github.ref == format/);
});

test("explicit approvals are scoped to authorized bots and the latest commit; malformed summaries fail closed", () => {
  const data = { head: "new", comments: [], reviews: [], threads: [] };
  const approval = { id: 1, user: bot, state: "APPROVED", commit_id: "new" };
  assert.equal(policy.evaluate_review({ ...data, reviews: [approval] }).ready, true);
  for (const state of ["COMMENTED", "PENDING", "DISMISSED", "CHANGES_REQUESTED"]) assert.equal(policy.evaluate_review({ ...data, reviews: [{ ...approval, state }] }).ready, false);
  assert.equal(policy.evaluate_review({ ...data, reviews: [approval, { ...approval, id: 2, state: "CHANGES_REQUESTED" }] }).ready, false);
  assert.equal(policy.evaluate_review({ ...data, comments: [{ ...summary("new"), body: '<!-- codex-pull-request-review-summary --><!-- codex-review-state:v1 {invalid -->' }] }).ready, false);
  assert.equal(policy.evaluate_review({ ...data, reviews: [{ ...approval, user: { id: 1, type: "Bot" } }] }).ready, false);
  assert.equal(policy.evaluate_review({ ...data, reviews: [{ ...approval, commit_id: "old" }] }).ready, false);
});
test("Claude is permitted only after bounded Codex attempts; findings never activate fallback", () => {
  const attempts = [0, 20, 40].map(minutes => ({ head: "new", time: minutes * 60000 }));
  const data = { head: "new", comments: [], reviews: [], attempts, now: 60 * 60000 };
  assert.equal(policy.fallback_allowed(data), true);
  assert.equal(policy.fallback_allowed({ ...data, now: 59 * 60000 }), false);
  assert.equal(policy.fallback_allowed({ ...data, attempts: attempts.slice(0, 2) }), false);
  assert.equal(policy.fallback_allowed({ ...data, comments: [summary("new", true)] }), false);
  assert.equal(policy.fallback_allowed({ ...data, reviews: [{ user: bot, commit_id: "new", state: "CHANGES_REQUESTED" }] }), false);
  const approval = { id: 1, user: { id: 123, type: "Bot" }, state: "APPROVED", commit_id: "new" };
  const input = { head: "new", comments: [], reviews: [approval], threads: [], claudeId: 123 };
  assert.equal(policy.evaluate_review(input).ready, false);
  assert.equal(policy.evaluate_review({ ...input, fallback: true }).ready, true);
  assert.equal(policy.evaluate_review({ ...input, fallback: true, comments: [summary("new", true)] }).ready, false);
});
test("newer successful checks supersede historical failures; required checks must exist and succeed", () => {
  const success = { id: 2, name: "Required assurance", app: { id: 15368 }, status: "completed", conclusion: "success" };
  assert.equal(policy.required_checks([{ ...success, id: 1, conclusion: "failure" }, success]), true);
  for (const conclusion of [null, "failure", "skipped", "cancelled", "timed_out"]) assert.equal(policy.required_checks([{ ...success, conclusion }]), false);
  assert.equal(policy.required_checks([]), false);
  assert.equal(policy.required_checks([{ ...success, app: { id: 1 } }]), false);
});
test("branch eligibility and persisted event keys prevent recursive PR creation and duplicate outcomes", () => {
  for (const branch of ["main", "release/1", "dependabot/x", "codex/tmp/x", "feature/automation/x", "fix/x;echo"]) assert.equal(policy.eligible_branch(branch), false);
  for (const branch of ["codex/cicd-hardening", "feature/reader", "fix/import"]) assert.equal(policy.eligible_branch(branch), true);
  assert.equal(policy.notification_key("a/b", 1, "sha", "review", "passed"), policy.notification_key("a/b", 1, "sha", "review", "passed"));
  assert.notEqual(policy.notification_key("a/b", 1, "sha", "review", "issues"), policy.notification_key("a/b", 1, "sha", "review", "passed"));
});

test("outstanding findings survive new commits and Claude can re-review its own fallback findings", () => {
  const old = { id: 1, user: { id: 123, type: "Bot" }, state: "CHANGES_REQUESTED", commit_id: "old" };
  const data = { head: "new", comments: [summary("new")], reviews: [old], threads: [], claudeId: 123 };
  assert.equal(policy.evaluate_review(data).ready, false);
  assert.equal(policy.fallback_allowed({ ...data, attempts: [], now: Date.now() }), true);
  assert.equal(policy.evaluate_review({ ...data, fallback: true, reviews: [old, { ...old, id: 2, state: "APPROVED", commit_id: "new" }] }).ready, true);
  assert.equal(policy.fallback_allowed({ ...data, comments: [summary("new", true)], attempts: [], now: Date.now() }), false);
});

function inline_script(source) {
  return source.split("          script: |\n")[1].split("\n").filter(line => line === "" || line.startsWith("            ")).map(line => line.slice(12)).join("\n");
}
test("trusted verifier paginates threads, rejects moving heads and API failures, and deduplicates notifications", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../.github/workflows/review-readiness.yml", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const script = inline_script(source);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const run = new AsyncFunction("github", "context", "core", "process", script);
  async function scenario({ moving = false, apiError = false, unresolved = false, repeat = false } = {}) {
    const pr = { number: 1, state: "open", head: { sha: "new", ref: "codex/fix", repo: { full_name: "owner/repo" } }, base: { ref: "main" }, draft: false, mergeable: true, html_url: "https://example.com/pr" };
    const comments = [summary("new")], updates = [], cursors = [];
    let reads = 0, posts = 0;
    const listComments = () => {}, listReviews = () => {}, listChecks = () => {};
    const github = { rest: {
      pulls: { get: async () => ({ data: { ...pr, head: { ...pr.head, sha: moving && ++reads > 1 ? "changed" : "new" } } }), listReviews },
      issues: { listComments, createComment: async ({ body }) => { posts++; comments.push({ body, user: { id: 41898282, type: "Bot" } }); } },
      checks: { create: async () => ({ data: { id: 1 } }), update: async value => { updates.push(value); }, listForRef: listChecks },
      repos: { get: async () => ({ data: { allow_auto_merge: false } }) },
    }, paginate: async (method, options) => {
      assert.equal(options.per_page, 100);
      if (apiError) throw new Error("API unavailable");
      if (method === listComments) return comments;
      if (method === listReviews) return [];
      if (method === listChecks) return [{ id: 2, name: "Required assurance", app: { id: 15368 }, status: "completed", conclusion: "success" }];
      throw new Error("Unexpected API");
    }, graphql: async (_query, { cursor }) => {
      if (_query.includes("comments(first:")) return { repository: { pullRequest: { comments: { nodes: comments.map(item => ({ databaseId: item.id, body: item.body, author: { login: item.user?.login }, lastEditedAt: null })), pageInfo: { hasNextPage: false } } } } };
      cursors.push(cursor); return { repository: { pullRequest: { reviewThreads: { nodes: cursor ? [{ isResolved: !unresolved }] : [], pageInfo: { hasNextPage: !cursor, endCursor: cursor ? null : "next" } } } } }; } };
    const context = { repo: { owner: "owner", repo: "repo" }, payload: { pull_request: { number: 1 } }, serverUrl: "https://github.com", runId: 1 };
    const core = { summary: { addHeading() { return this; }, addRaw() { return this; }, async write() {} } };
    const invoke = () => run(github, context, core, { env: {} });
    if (apiError) await assert.rejects(invoke, /API unavailable/);
    else { await invoke(); if (repeat) await invoke(); assert.ok(cursors.includes("next")); }
    return { updates, posts };
  }
  for (const options of [{ moving: true }, { unresolved: true }, { apiError: true }]) assert.equal((await scenario(options)).updates.at(-1).conclusion, "failure");
  const success = await scenario({ repeat: true });
  assert.equal(success.updates.at(-1).conclusion, "success"); assert.equal(success.posts, 1);
  assert.match(source, /group: review-readiness-repository/);
  assert.doesNotMatch(source, /^  pull_request_review:/m);
});
test("Claude workflow compiles and embeds the same authenticated fallback policy without checkout", async () => {
  const { readFileSync } = await import("node:fs");
  const workflow = readFileSync(new URL("../.github/workflows/claude-review.yml", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const policySource = readFileSync(new URL("../security/review-policy.cjs", import.meta.url), "utf8").replaceAll("\r\n", "\n").split("module.exports")[0].trim();
  const script = inline_script(workflow);
  assert.ok(script.includes(policySource));
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  assert.doesNotThrow(() => new AsyncFunction("github", "context", "core", script));
  assert.doesNotMatch(workflow, /uses: actions\/checkout/);
  assert.match(workflow, /CLAUDE_FALLBACK_ENABLED == 'true'/);
});

test("comment authentication paginates and rejects edited-by-another-user or mismatched bodies", async () => {
  const comments = [summary("new"), { ...summary("new"), id: 2 }, { ...summary("new"), id: 3 }];
  const github = { graphql: async (_query, { cursor }) => ({ repository: { pullRequest: { comments: {
    nodes: cursor ? [{ databaseId: 2, body: comments[1].body, author: { login: bot.login }, editor: { login: "owner" }, lastEditedAt: "now" }, { databaseId: 3, body: "different", author: { login: bot.login }, lastEditedAt: null }] : [{ databaseId: 1, body: comments[0].body, author: { login: bot.login }, editor: { login: bot.login }, lastEditedAt: "now" }],
    pageInfo: { hasNextPage: !cursor, endCursor: cursor ? null : "page2" },
  } } } }) };
  await policy.authenticate_comments(github, "owner", "repo", 1, comments);
  assert.deepEqual(comments.map(item => item.authentic), [true, false, false]);
});

test("Claude API review is mocked end to end: approvals, malformed responses, outages and moving heads", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../.github/workflows/claude-review.yml", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const execute = new AsyncFunction("github", "context", "process", "fetch", "setTimeout", inline_script(source));
  async function scenario({ malformed = false, unavailable = false, moving = false, findings = false } = {}) {
    const head = "a".repeat(40), published = [];
    let calls = 0, reads = 0;
    const now = Date.now();
    const comments = [{ id: 7, user: { id: 41898282, type: "Bot", login: "github-actions[bot]" }, body: `<!-- votic-review-request:v2 ${head} ${JSON.stringify([now - 61 * 60000, now - 41 * 60000, now - 21 * 60000])} -->` }];
    if (findings) comments.push(summary(head, true));
    const listComments = () => {}, listReviews = () => {}, listFiles = () => {};
    const github = { constructor: class { constructor() { this.rest = { pulls: { createReview: async review => { published.push(review); } } }; } },
      rest: { users: { getByUsername: async () => ({ data: { id: 123, type: "Bot" } }) },
        pulls: { get: async () => ({ data: { number: 1, changed_files: 1, state: "open", draft: false, base: { ref: "main" }, head: { sha: moving && ++reads > 1 ? "different" : head, repo: { full_name: "owner/repo" } } } }), listReviews, listFiles }, issues: { listComments } },
      paginate: async method => method === listComments ? comments : method === listReviews ? [] : [{ filename: "app.js", status: "modified", patch: "@@ -1 +1 @@\n-old\n+new" }],
      graphql: async () => ({ repository: { pullRequest: { comments: { nodes: comments.map(item => ({ databaseId: item.id, body: item.body, author: { login: item.user.login }, lastEditedAt: null })), pageInfo: { hasNextPage: false } } } } }),
    };
    const fetch = async () => { calls++; return { ok: !unavailable, status: unavailable ? 503 : 200, json: async () => ({ stop_reason: malformed ? "max_tokens" : "end_turn", content: [{ type: "text", text: JSON.stringify({ head, result: "approved", findings: [] }) }] }) }; };
    const promise = execute(github, { repo: { owner: "owner", repo: "repo" } }, { env: { PR_NUMBER: "1", REVIEW_HEAD: head, CLAUDE_BOT_ID: "123", CLAUDE_MODEL: "mock-model", ANTHROPIC_API_KEY: "mock-key", REVIEW_APP_SLUG: "mock-reviewer" } }, fetch, callback => callback());
    if (malformed || unavailable || moving || findings) await assert.rejects(promise);
    else { await promise; assert.equal(published[0].event, "APPROVE"); assert.equal(published[0].commit_id, head); }
    return { calls, published };
  }
  assert.equal((await scenario()).published.length, 1);
  for (const options of [{ malformed: true }, { moving: true }, { findings: true }]) assert.equal((await scenario(options)).published.length, 0);
  const outage = await scenario({ unavailable: true }); assert.equal(outage.calls, 3); assert.equal(outage.published.length, 0);
});

test("verified Codex quota failures permit fallback but never masquerade as approval or bypass findings", () => {
  const failed = summary("new", true); failed.body = failed.body.replace('"status":"completed"', '"status":"failed"');
  const quota = { user: bot, authentic: true, created_at: failed.updated_at, body: "You have reached your Codex usage limits for code reviews. See your dashboard." };
  const data = { head: "new", comments: [failed, quota], reviews: [], threads: [], attempts: [], now: Date.now() };
  assert.equal(policy.codex_unavailable(data), true); assert.equal(policy.fallback_allowed(data), true); assert.equal(policy.evaluate_review(data).ready, false);
  assert.equal(policy.codex_unavailable({ ...data, reviews: [{ user: bot, commit_id: "new", state: "CHANGES_REQUESTED" }] }), false);
  for (const change of [{ authentic: false }, { user: { id: 1, type: "Bot" } }, { created_at: "2026-01-01T00:00:00Z" }, { body: "The service is unavailable" }]) assert.equal(policy.codex_unavailable({ ...data, comments: [failed, { ...quota, ...change }] }), false);
});
