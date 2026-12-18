import { test } from "node:test";
import assert from "node:assert/strict";
import policy from "../security/review-policy.cjs";
const bot = { id: 199175422, type: "Bot", login: "codex[bot]", node_id: "BOT_codex" };
const summary = (sha, findings = false, user = bot) => ({ id: 1, node_id: "COMMENT_1", user, authentic: true, updated_at: "2026-11-22T12:00:00Z", body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: { commit_sha: sha, status: "completed", has_any_findings: findings } })} -->` });
test("current Codex receipts require an authenticated bot, matching commit and a clean verdict", () => {
  const head = "a30a194e121bbe77253032b111ce3d0451a2289c";
  const receipt = { ...summary(head), body: "<!-- codex-review-receipt:v1 -->\n\nCodex Review: Didn't find any major issues. Keep them coming!\n\n**Reviewed commit:** `a30a194e12`" };
  const data = { head, comments: [receipt], reviews: [], threads: [] };
  assert.equal(policy.evaluate_review(data).ready, true);
  for (const change of [{ authentic: false }, { user: { id: 1, type: "Bot" } }, { body: receipt.body.replace("a30a194e12", "bbbbbbbbbb") }, { body: receipt.body.replace("a30a194e12", "a30a194") }, { body: receipt.body.replace("Didn't find any major issues.", "Found issues.") }]) {
    assert.equal(policy.evaluate_review({ ...data, comments: [{ ...receipt, ...change }] }).ready, false);
  }
  assert.equal(policy.evaluate_review({ ...data, threads: [{ isResolved: false }] }).ready, false);
  assert.equal(policy.evaluate_review({ ...data, reviews: [{ id: 2, user: bot, commit_id: head, state: "CHANGES_REQUESTED" }] }).ready, false);
  assert.equal(policy.evaluate_review({ ...data, comments: [receipt, { ...summary(head, true), id: 2, updated_at: "2026-12-18T12:00:00Z" }] }).ready, false);
});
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
  assert.match(workflow, /github.ref == 'refs\/heads\/main'/);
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
  async function scenario({ app = true, moving = false, apiError = false, unresolved = false, repeat = false, multi = false, createError = false, updateError = false, mergeError = false, notificationError = false, mergeable = true } = {}) {
    const pr = { number: 1, state: "open", head: { sha: "new", ref: "codex/fix", repo: { full_name: "owner/repo" } }, base: { ref: "main" }, draft: false, mergeable, html_url: "https://example.com/pr" };
    const comments = [summary("new")], updates = [], cursors = [];
    let reads = 0, posts = 0;
    const listComments = () => {}, listReviews = () => {}, listChecks = () => {}, listPulls = () => {};
    const github = { constructor: class { constructor() { this.rest = github.rest; this.graphql = github.graphql; } }, rest: {
      users: { getByUsername: async () => ({ data: { id: 456, type: "Bot" } }) },
      pulls: { list: listPulls, get: async () => ({ data: { ...pr, head: { ...pr.head, sha: moving && ++reads > 1 ? "changed" : "new" } } }), listReviews },
      issues: { listComments, createComment: async ({ body }) => { if (notificationError) throw new Error("notification unavailable"); posts++; comments.push({ id: 10, node_id: "COMMENT_10", body, user: { id: app ? 456 : 41898282, node_id: "BOT_auto", type: "Bot", login: "votic-auto[bot]" } }); } },
      checks: { create: async ({ head_sha }) => { if (createError && head_sha === "broken") throw new Error("create unavailable"); return { data: { id: head_sha === "broken" ? 1 : 2 } }; }, update: async value => { updates.push(value); if (updateError && value.check_run_id === 1) throw new Error("update unavailable"); }, listForRef: listChecks },
      repos: { get: async () => ({ data: { allow_auto_merge: mergeError } }) },
    }, paginate: async (method, options) => {
      assert.equal(options.per_page, 100);
      if (method === listPulls) return [{ ...pr, head: { ...pr.head, sha: "broken" } }, { ...pr, number: 2 }];
      if (apiError && (!multi || options.issue_number === 1)) throw new Error("API unavailable");
      if (method === listComments) return comments;
      if (method === listReviews) return [];
      if (method === listChecks) return [{ id: 2, name: "Required assurance", app: { id: 15368 }, status: "completed", conclusion: "success" }];
      throw new Error("Unexpected API");
    }, graphql: async (_query, { cursor }) => {
      if (_query.includes("enablePullRequestAutoMerge")) { assert.ok(!updates.some(item => item.conclusion === "success")); throw new Error("merge unavailable"); }
      if (_query.includes("comments(first:")) return { repository: { pullRequest: { comments: { nodes: comments.map(item => ({ id: item.node_id, body: item.body, author: { id: item.user?.node_id }, lastEditedAt: null })), pageInfo: { hasNextPage: false } } } } };
      cursors.push(cursor); return { repository: { pullRequest: { reviewThreads: { nodes: cursor ? [{ isResolved: !unresolved }] : [], pageInfo: { hasNextPage: !cursor, endCursor: cursor ? null : "next" } } } } }; } };
    const context = { repo: { owner: "owner", repo: "repo" }, payload: multi ? {} : { pull_request: { number: 1 } }, serverUrl: "https://github.com", runId: 1 };
    const core = { summary: { addHeading() { return this; }, addRaw() { return this; }, async write() {} } };
    const invoke = () => run(github, context, core, { env: app ? { APP_TOKEN: "mock-token", AUTOMATION_APP_SLUG: "votic-auto" } : {} });
    if (apiError || createError || updateError || mergeError || notificationError) await assert.rejects(invoke, /unavailable/);
    else { await invoke(); if (repeat) await invoke(); assert.ok(cursors.includes("next")); }
    return { updates, posts };
  }
  for (const options of [{ moving: true }, { unresolved: true }, { apiError: true }]) assert.equal((await scenario(options)).updates.at(-1).conclusion, "failure");
  for (const failure of [{ apiError: true }, { createError: true }, { apiError: true, updateError: true }]) {
    const isolated = await scenario({ ...failure, multi: true });
    assert.equal(isolated.updates.at(-1).check_run_id, 2);
    assert.equal(isolated.updates.at(-1).conclusion, "success");
  }
  for (const effects of [{ mergeError: true }, { notificationError: true }]) assert.equal((await scenario(effects)).updates.at(-1).conclusion, "success");
  assert.equal((await scenario({ mergeable: null })).posts, 0);
  const success = await scenario({ repeat: true });
  assert.equal(success.updates.at(-1).conclusion, "success"); assert.equal(success.posts, 1);
  const builtin = await scenario({ app: false, repeat: true });
  assert.equal(builtin.updates.at(-1).conclusion, "success"); assert.equal(builtin.posts, 1);
  assert.equal((await scenario({ app: false, unresolved: true })).updates.at(-1).conclusion, "failure");
  assert.equal((await scenario({ app: false, moving: true })).updates.at(-1).conclusion, "failure");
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
  const comments = [{ ...summary("new"), id: 7783245341 }, { ...summary("new"), id: 7783245342, node_id: "COMMENT_2" }, { ...summary("new"), id: 7783245343, node_id: "COMMENT_3" }];
  const github = { graphql: async (_query, { cursor }) => ({ repository: { pullRequest: { comments: {
    nodes: cursor ? [{ id: "COMMENT_2", body: comments[1].body, author: { id: bot.node_id, login: "codex" }, editor: { id: "USER_owner", login: "owner" }, lastEditedAt: "now" }, { id: "COMMENT_3", body: "different", author: { id: bot.node_id, login: "codex" }, lastEditedAt: null }] : [{ id: "COMMENT_1", body: comments[0].body, author: { id: bot.node_id, login: "codex" }, editor: { id: bot.node_id, login: "codex" }, lastEditedAt: "now" }],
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
  async function scenario({ malformed = false, unavailable = false, moving = false, findings = false, fenced = false } = {}) {
    const head = "a".repeat(40), published = [];
    let calls = 0, reads = 0;
    const now = Date.now();
    const comments = [now - 61 * 60000, now - 41 * 60000, now - 21 * 60000].map((time, index) => ({ id: index + 7, node_id: `COMMENT_${index + 7}`, user: { id: 456, node_id: "BOT_auto", type: "Bot", login: "votic-auto[bot]" }, created_at: new Date(time).toISOString(), body: `<!-- votic-review-request:v3 ${head} ${index + 1} -->\n@codex review the latest commit ${head}.` }));
    if (findings) comments.push(summary(head, true));
    const listComments = () => {}, listReviews = () => {}, listFiles = () => {};
    const github = { constructor: class { constructor() { this.rest = { pulls: { createReview: async review => { published.push(review); } } }; } },
      rest: { apps: { getBySlug: async () => ({ data: { id: 789, slug: "votic-auto" } }) }, users: { getByUsername: async ({ username }) => ({ data: { id: username === "votic-auto[bot]" ? 456 : 123, type: "Bot" } }) },
        pulls: { get: async () => ({ data: { number: 1, changed_files: 1, state: "open", draft: false, base: { ref: "main" }, head: { sha: moving && ++reads > 1 ? "different" : head, repo: { full_name: "owner/repo" } } } }), listReviews, listFiles }, issues: { listComments } },
      paginate: async method => method === listComments ? comments : method === listReviews ? [] : [{ filename: "app.js", status: "modified", patch: "@@ -1 +1 @@\n-old\n+new" }],
      graphql: async () => ({ repository: { pullRequest: { comments: { nodes: comments.map(item => ({ id: item.node_id, body: item.body, author: { id: item.user.node_id }, lastEditedAt: null })), pageInfo: { hasNextPage: false } } } } }),
    };
    const fetch = async (_url, options) => { assert.equal(options.headers["anthropic-version"], "2026-10-21"); const request = JSON.parse(options.body); assert.equal(request.output_config.format.type, "json_schema"); assert.deepEqual(request.output_config.format.schema.required, ["head", "result", "findings"]); calls++; return { ok: !unavailable, status: unavailable ? 503 : 200, json: async () => ({ stop_reason: malformed ? "max_tokens" : "end_turn", content: [{ type: "text", text: fenced ? "```json\n{}\n```" : JSON.stringify({ head, result: "approved", findings: [] }) }] }) }; };
    const promise = execute(github, { repo: { owner: "owner", repo: "repo" } }, { env: { PR_NUMBER: "1", REVIEW_HEAD: head, CLAUDE_BOT_ID: "123", CLAUDE_MODEL: "mock-model", ANTHROPIC_API_KEY: "mock-key", REVIEW_APP_SLUG: "mock-reviewer", AUTOMATION_APP_ID: "789", AUTOMATION_APP_SLUG: "votic-auto", AUTOMATION_BOT_ID: "456" } }, fetch, callback => callback());
    if (malformed || unavailable || moving || findings || fenced) await assert.rejects(promise);
    else { await promise; assert.equal(published[0].event, "APPROVE"); assert.equal(published[0].commit_id, head); }
    return { calls, published };
  }
  assert.equal((await scenario()).published.length, 1);
  for (const options of [{ malformed: true }, { moving: true }, { findings: true }, { fenced: true }]) assert.equal((await scenario(options)).published.length, 0);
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


test("only genuine spaced App-created requests authorize retry history", () => {
  const head = "a".repeat(40);
  const make = (number, time) => ({ user: { id: 456, type: "Bot" }, authentic: true, created_at: new Date(time).toISOString(), body: `<!-- votic-review-request:v3 ${head} ${number} -->\n@codex review the latest commit ${head}.` });
  const own = make(1, 0);
  assert.deepEqual(policy.request_attempts([own], head, 456), [{ head, number: 1, time: 0 }]);
  assert.deepEqual(policy.request_attempts([{ ...own, user: { id: 41898282, type: "Bot" } }], head, 456), []);
  assert.deepEqual(policy.request_attempts([own], head, 0), []);
  assert.throws(() => policy.request_attempts([{ ...own, authentic: false }], head, 456), /refusing a duplicate/);
  assert.throws(() => policy.request_attempts([own, own], head, 456), /Ambiguous/);
  assert.throws(() => policy.request_attempts([own, make(2, 1000)], head, 456), /unspaced/);
  assert.throws(() => policy.request_attempts([make(2, 1200000)], head, 456), /Ambiguous/);
  assert.equal(policy.request_attempts([make(3, 2400000), own, make(2, 1200000)], head, 456).length, 3);
});

test("Claude follow-up approval remains authorized after superseding its own requested changes", () => {
  const user = { id: 123, type: "Bot" };
  const reviews = [{ id: 1, user, state: "CHANGES_REQUESTED", commit_id: "old" }, { id: 2, user, state: "APPROVED", commit_id: "new" }];
  const data = { head: "new", comments: [], reviews, threads: [], claudeId: 123, attempts: [], now: Date.now() };
  const fallback = policy.fallback_allowed(data);
  assert.equal(fallback, true);
  assert.equal(policy.evaluate_review({ ...data, fallback }).ready, true);
  assert.equal(policy.fallback_allowed({ ...data, reviews: reviews.slice(1) }), false);
  assert.equal(policy.fallback_allowed({ ...data, comments: [summary("new", true)] }), false);
  assert.equal(policy.fallback_allowed({ ...data, reviews: [...reviews, { id: 3, user: bot, state: "CHANGES_REQUESTED", commit_id: "new" }] }), false);
});

test("assurance outcome notifications cannot run for a requested or in-progress run", async () => {
  const { readFileSync } = await import("node:fs");
  const workflow = readFileSync(new URL("../.github/workflows/review-readiness.yml", import.meta.url), "utf8");
  const condition = workflow.split("  notify-assurance:")[1].split("\n").find(line => line.trim().startsWith("if:"));
  assert.match(condition, /github.event.action == 'completed'/);
});


test("privileged App keys are confined to named main-only deployment environments", async () => {
  const { readFileSync } = await import("node:fs");
  for (const [name, environment] of [["review-readiness.yml", "ci-automation"], ["branch-pull-request.yml", "ci-automation"], ["claude-review.yml", "ci-reviewer"]]) {
    const source = readFileSync(new URL("../.github/workflows/" + name, import.meta.url), "utf8");
    assert.ok(source.includes("    environment: " + environment));
  }
});


test("fallback dispatch retries failed runs within a bound but does not duplicate active or successful runs", () => {
  const make = (status, conclusion, head = "new") => ({ display_title: `Claude review PR 64 at ${head}`, status, conclusion });
  assert.equal(policy.should_dispatch_claude([], 64, "new"), true);
  assert.equal(policy.should_dispatch_claude([make("completed", "failure")], 64, "new"), true);
  assert.equal(policy.should_dispatch_claude([make("completed", "failure"), make("completed", "cancelled")], 64, "new"), true);
  assert.equal(policy.should_dispatch_claude(Array(3).fill(make("completed", "failure")), 64, "new"), false);
  for (const item of [make("queued", null), make("in_progress", null), make("completed", "success")]) assert.equal(policy.should_dispatch_claude([item], 64, "new"), false);
  assert.equal(policy.should_dispatch_claude([make("completed", "success", "old")], 64, "new"), true);
});

test("one-shot assurance notices do not share the review pending-run concurrency group", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../.github/workflows/review-readiness.yml", import.meta.url), "utf8");
  assert.doesNotMatch(source, /^concurrency:/m);
  assert.match(source.split("  notify-assurance:")[1], /group: assurance-notice-/);
  assert.match(source, /github.event.comment.author_association/);
});


test("review readiness supports the built-in token while retaining optional App credentials", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../.github/workflows/review-readiness.yml", import.meta.url), "utf8");
  assert.match(source, /permission-checks: write/);
  assert.doesNotMatch(source, /if \(!automation\) throw new Error/);
  assert.match(source, /: github;/);
  assert.match(source, /      checks: write/);
  assert.match(source, /automation.rest.checks.create/);
  assert.doesNotMatch(source, /github.rest.checks.(create|update)/);
});


test("quota unavailability does not stop bounded primary retries when Claude is unconfigured", () => {
  const data = { completed: false, findings: false, fallback: true, claudeConfigured: false, attempts: [], now: 3600000 };
  assert.equal(policy.should_request_codex(data), true);
  assert.equal(policy.should_request_codex({ ...data, claudeConfigured: true }), false);
  assert.equal(policy.should_request_codex({ ...data, attempts: [{ time: 3500000 }] }), false);
  assert.equal(policy.should_request_codex({ ...data, attempts: [{ time: 0 }, { time: 1200000 }, { time: 2400000 }] }), false);
  assert.equal(policy.should_request_codex({ ...data, findings: true }), false);
});

test("scheduled and formal-review reconciliation use trusted main and scan current PR state", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../.github/workflows/review-readiness.yml", import.meta.url), "utf8");
  assert.match(source, /github.ref == 'refs\/heads\/main'/);
  assert.doesNotMatch(source, /github.event.repository.default_branch/);
  assert.doesNotMatch(source, /pr.head.sha !== payload.workflow_run.head_sha/);
  assert.match(source, /workflows: \[Assurance, Review evidence changed, Claude fallback review\]/);
  assert.match(source, /: 41898282;/);
  const signal = readFileSync(new URL("../.github/workflows/review-event-signal.yml", import.meta.url), "utf8");
  assert.match(signal, /pull_request_review:/);
  assert.match(signal, /pull_request_review_comment:/);
  assert.doesNotMatch(signal, /uses: actions\/checkout|secrets\./);
});


test("outcome notices authenticate and deduplicate App markers without trusting shared Actions comments", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../.github/workflows/review-readiness.yml", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const notify = inline_script(source.slice(source.indexOf("  notify-assurance:")));
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const execute = new AsyncFunction("github", "context", "process", notify);
  const marker = "<!-- votic-event:v1 owner/repo:64:new:checks:failed -->";
  const comments = [{ id: 9, node_id: "COMMENT_9", user: { id: 41898282, node_id: "BOT_shared", type: "Bot" }, body: marker }];
  let posts = 0;
  const associated = () => {}, listComments = () => {};
  const github = { constructor: class { constructor() { this.rest = github.rest; } },
    rest: { users: { getByUsername: async () => ({ data: { id: 456, type: "Bot" } }) }, repos: { listPullRequestsAssociatedWithCommit: associated },
      issues: { listComments, createComment: async ({ body }) => { posts++; comments.push({ id: 10, node_id: "COMMENT_10", user: { id: 456, node_id: "BOT_auto", type: "Bot" }, body }); } } },
    paginate: async method => method === associated ? [{ number: 64, state: "open", head: { sha: "new" } }] : comments,
    graphql: async () => ({ repository: { pullRequest: { comments: { nodes: comments.map(item => ({ id: item.node_id, body: item.body, author: { id: item.user.node_id }, lastEditedAt: null })), pageInfo: { hasNextPage: false } } } } }),
  };
  const context = { repo: { owner: "owner", repo: "repo" }, serverUrl: "https://github.com", payload: { workflow_run: { head_sha: "new", head_branch: "codex/fix", event: "pull_request", conclusion: "failure", html_url: "https://example.com/run" } } };
  for (let i = 0; i < 2; i++) await execute(github, context, { env: { APP_TOKEN: "mock", APP_SLUG: "votic-auto" } });
  assert.equal(posts, 1);
});


test("untrusted review signals are rejected before joining the privileged concurrency group", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../.github/workflows/review-readiness.yml", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const admission = source.slice(source.indexOf("  admit-review:"));
  assert.doesNotMatch(admission, /concurrency:|environment:|secrets\./);
  const execute = new (Object.getPrototypeOf(async function () {}).constructor)("github", "context", "core", "process", inline_script(admission));
  async function check(actor, permission) {
    let permitted;
    const github = { rest: { repos: { getCollaboratorPermissionLevel: async () => ({ data: { permission } }) } } };
    await execute(github, { repo: { owner: "owner", repo: "repo" }, payload: { workflow_run: { name: "Review evidence changed", actor } } }, { setOutput: (_key, value) => { permitted = value; } }, { env: { CLAUDE_BOT_ID: "123", AUTOMATION_BOT_ID: "456" } });
    return permitted;
  }
  assert.equal(await check({ type: "User", login: "outsider" }, "read"), "false");
  assert.equal(await check({ type: "User", login: "collaborator" }, "write"), "true");
  assert.equal(await check({ type: "Bot", id: 999 }, "write"), "false");
  assert.equal(await check({ type: "Bot", id: 123 }), "true");
});


test("unverifiable existing App notices cannot cause a self-triggering duplicate-notification loop", () => {
  const marker = "<!-- event -->";
  const notice = { user: { id: 456, type: "Bot" }, authentic: true, body: marker };
  assert.equal(policy.notification_sent([notice], 456, marker), true);
  assert.equal(policy.notification_sent([{ ...notice, user: { id: 41898282, type: "Bot" } }], 456, marker), false);
  assert.throws(() => policy.notification_sent([{ ...notice, authentic: false }], 456, marker), /refusing a duplicate notice/);
});


test("old Codex requested changes block fallback and merge but permit primary re-review on a new head", () => {
  const change = { id: 1, user: bot, state: "CHANGES_REQUESTED", commit_id: "old" };
  const data = { head: "new", comments: [], reviews: [change, { ...change, id: 2, state: "COMMENTED", commit_id: "new" }], threads: [], attempts: [0, 20, 40].map(value => ({ head: "new", time: value * 60000 })), now: 60 * 60000 };
  assert.equal(policy.evaluate_review(data).ready, false);
  assert.equal(policy.fallback_allowed(data), false);
  assert.equal(policy.current_findings(data), false);
  assert.equal(policy.should_request_codex({ completed: false, findings: policy.current_findings(data), fallback: false, claudeConfigured: false, attempts: [], now: data.now }), true);
  const current = { ...data, reviews: [{ ...change, commit_id: "new" }] };
  assert.equal(policy.current_findings(current), true);
  assert.equal(policy.evaluate_review({ ...data, comments: [summary("new")] }).ready, true);
  assert.equal(policy.evaluate_review({ ...current, comments: [summary("new")] }).ready, false);
});

test("ordinary comments do not revoke an approval or clear a changes-requested review", () => {
  const user = { id: 123, type: "Bot" };
  const base = { head: "new", comments: [], threads: [], claudeId: 123, fallback: true };
  const approved = { id: 1, user, state: "APPROVED", commit_id: "new" };
  assert.equal(policy.evaluate_review({ ...base, reviews: [approved, { ...approved, id: 2, state: "COMMENTED" }] }).ready, true);
  const changes = { ...approved, state: "CHANGES_REQUESTED", commit_id: "old" };
  assert.equal(policy.evaluate_review({ ...base, reviews: [changes, { ...approved, id: 2, state: "COMMENTED" }] }).ready, false);
});

test("primary retries leave a one-minute margin over authenticated server spacing", () => {
  const data = { completed: false, findings: false, fallback: false, claudeConfigured: false, attempts: [{ time: 0 }] };
  assert.equal(policy.should_request_codex({ ...data, now: 20 * 60000 }), false);
  assert.equal(policy.should_request_codex({ ...data, now: 21 * 60000 - 1 }), false);
  assert.equal(policy.should_request_codex({ ...data, now: 21 * 60000 }), true);
});
test("main push assurance runs cannot evict another commit's pending artifact build", async () => {
  const { readFileSync } = await import("node:fs");
  const workflow = readFileSync(new URL("../.github/workflows/assurance.yml", import.meta.url), "utf8");
  assert.ok(workflow.includes("(github.event_name == 'push' && github.sha)"));
  const group = ({ number, event, sha, ref }) => number || (event === "push" && sha) || ref;
  assert.notEqual(group({ event: "push", sha: "a", ref: "main" }), group({ event: "push", sha: "b", ref: "main" }));
  assert.equal(group({ number: 64, event: "pull_request", sha: "a" }), group({ number: 64, event: "pull_request", sha: "b" }));
  const review = readFileSync(new URL("../.github/workflows/review-readiness.yml", import.meta.url), "utf8");
  assert.ok(review.includes("run.event === 'push' && run.conclusion === 'cancelled') return"));
});
