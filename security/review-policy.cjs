const BOT_ID = 199175422;
function trusted(user, id) { return Number.isSafeInteger(id) && id > 0 && user?.id === id && user?.type === "Bot"; }
function codex_state(comments, head) {
  const summaries = comments.filter(item => trusted(item.user, BOT_ID) && item.authentic === true && (item.body?.startsWith("<!-- codex-pull-request-review-summary -->") || item.body?.startsWith("<!-- codex-review-receipt:v1 -->")))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || b.id - a.id);
  if (!summaries.length) return null;
  if (summaries[0].body.startsWith("<!-- codex-review-receipt:v1 -->")) {
    const body = summaries[0].body;
    const commit = body.match(/^\*\*Reviewed commit:\*\* `([0-9a-f]{10,40})`\s*$/m)?.[1];
    if (!/^[0-9a-f]{40}$/.test(head || "") || !commit || !head.startsWith(commit)) return null;
    const clean = /^Codex Review: Didn't find any major issues\.(?:[^\n]*)$/m.test(body);
    return { commit_sha: head, status: "completed", has_any_findings: !clean };
  }
  const match = summaries[0].body.match(/<!-- codex-review-state:v1 ([\s\S]*?) -->/);
  if (!match) return null;
  try { return JSON.parse(match[1]).code_review || null; } catch { return null; }
}
function codex_unavailable({ head, comments, reviews }) {
  const state = codex_state(comments, head);
  if (state?.commit_sha !== head || state.status !== "failed") return false;
  if (reviews.some(item => trusted(item.user, BOT_ID) && item.commit_id === head && !["PENDING", "DISMISSED"].includes(item.state))) return false;
  const summary = comments.filter(item => trusted(item.user, BOT_ID) && item.authentic === true && item.body?.startsWith("<!-- codex-pull-request-review-summary -->"))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || b.id - a.id)[0];
  const at = Date.parse(summary?.updated_at);
  // The live Codex integration marks a quota failure with has_any_findings=true, even though no review ran.
  // Accept only its authenticated, contemporaneous explicit quota notice, never arbitrary failure text.
  return Number.isFinite(at) && comments.some(item => trusted(item.user, BOT_ID) && item.authentic === true &&
    item.body?.startsWith("You have reached your Codex usage limits for code reviews.") &&
    Math.abs(Date.parse(item.created_at) - at) <= 120000);
}
function summary_findings(state) {
  return state.has_any_findings === true && state.has_unresolved_findings !== false || state.has_unresolved_findings === true;
}
function approved_reviewer(codexApproved, claudeApproved) {
  if (codexApproved) return "Codex";
  if (claudeApproved) return "Claude";
  return null;
}
function clean_summary(state, current) {
  return current && state.status === "completed" && state.has_any_findings === false && state.has_unresolved_findings !== true;
}
function validate_review_evidence(comments, reviews, threads) {
  if (![comments, reviews, threads].every(Array.isArray)) throw new Error("Incomplete review evidence");
}
function decisive_review(reviews, id, head) {
  return reviews.filter(item => trusted(item.user, id) && ["APPROVED", "CHANGES_REQUESTED"].includes(item.state) && (head === undefined || item.commit_id === head)).sort((a, b) => b.id - a.id)[0];
}
function codex_outstanding({ head, comments, reviews }) {
  const review = decisive_review(reviews, BOT_ID);
  const state = codex_state(comments, head);
  const clean = clean_summary(state, state?.commit_sha === head);
  return review?.state === "CHANGES_REQUESTED" && (review.commit_id === head || !clean);
}
function current_findings({ head, comments, reviews, claudeId = 0 }) {
  const state = codex_state(comments, head);
  const summary = state?.commit_sha === head && !codex_unavailable({ head, comments, reviews }) && summary_findings(state);
  return Boolean(summary || [BOT_ID, claudeId].some(id => decisive_review(reviews, id, head)?.state === "CHANGES_REQUESTED"));
}
// claude_run comes from find_claude_approval. It counts only while Codex itself says that it is out of usage and has
// not reviewed this commit. Codex does not repeat that notice for each new commit.
function claude_counts({ claude_run, comments, state, current }) {
  const out_of_usage = comments.some(item => trusted(item.user, BOT_ID) && item.authentic === true && item.body?.startsWith("You have reached your Codex usage limits for code reviews."));
  return claude_run === true && out_of_usage && !(current && state.status === "completed");
}
function evaluate_review({ head, comments, reviews, threads, claudeId = 0, fallback = false, claude_run = false }) {
  validate_review_evidence(comments, reviews, threads);
  const state = codex_state(comments, head);
  const current = state?.commit_sha === head;
  const codex = decisive_review(reviews, BOT_ID, head), claude = decisive_review(reviews, claudeId, head);
  const unresolved = threads.filter(thread => thread.isResolved !== true).length;
  const claude_reviewed = claude_counts({ claude_run, comments, state, current });
  const unavailable = claude_reviewed || codex_unavailable({ head, comments, reviews });
  const findings = (current && !unavailable && summary_findings(state)) || codex_outstanding({ head, comments, reviews }) || decisive_review(reviews, claudeId)?.state === "CHANGES_REQUESTED";
  const clean = clean_summary(state, current);
  const codexApproved = clean || codex?.state === "APPROVED";
  const claudeApproved = claude_reviewed || fallback && claude?.state === "APPROVED";
  const reviewer = approved_reviewer(codexApproved, claudeApproved);
  const completed = Boolean(reviewer) && !findings;
  const reasons = [];
  if (!completed) reasons.push("An authorized reviewer must explicitly approve this exact commit without unresolved findings.");
  if (unresolved) reasons.push(`${unresolved} review conversation(s) still need resolution.`);
  return { completed, ready: completed && unresolved === 0, reasons, reviewed: completed ? head : state?.commit_sha || null, unresolved, reviewer, findings: Boolean(findings) };
}
function claude_followup(reviews, head, claudeId) {
  const history = reviews.filter(item => trusted(item.user, claudeId) && ["APPROVED", "CHANGES_REQUESTED"].includes(item.state)).sort((a, b) => b.id - a.id);
  const latest = history[0];
  if (latest?.state === "CHANGES_REQUESTED") return latest.commit_id !== head;
  return latest?.state === "APPROVED" && latest.commit_id === head && history.slice(1).some(item => item.state === "CHANGES_REQUESTED" && item.commit_id !== head);
}
function request_attempts(comments, head, automationId) {
  const candidates = comments.filter(item => trusted(item.user, automationId) && item.body?.startsWith(`<!-- votic-review-request:v3 ${head} `));
  if (candidates.some(item => item.authentic !== true)) throw new Error("Existing automation request could not be authenticated; refusing a duplicate request");
  const attempts = candidates.map(item => {
    const match = item.body.match(/^<!-- votic-review-request:v3 ([0-9a-f]{40}) ([123]) -->\n@codex review/);
    const time = Date.parse(item.created_at);
    if (!match || match[1] !== head || !Number.isFinite(time)) throw new Error("Malformed automation request history");
    return { head, number: Number(match[2]), time };
  }).sort((a, b) => a.number - b.number);
  if (attempts.some((item, index) => item.number !== index + 1 || index > 0 && item.time - attempts[index - 1].time < 20 * 60 * 1000)) throw new Error("Ambiguous or unspaced automation request history");
  return attempts;
}
function fallback_allowed({ head, comments, reviews, attempts, now, claudeId = 0 }) {
  if (codex_outstanding({ head, comments, reviews })) return false;
  const state = codex_state(comments, head);
  if (codex_unavailable({ head, comments, reviews })) return true;
  if (state?.commit_sha === head && summary_findings(state)) return false;
  const followup = claude_followup(reviews, head, claudeId);
  if (followup && !reviews.some(item => trusted(item.user, BOT_ID) && item.commit_id === head && item.state === "CHANGES_REQUESTED")) return true;
  if (state?.commit_sha === head && state.status === "completed") return false;
  if (reviews.some(item => trusted(item.user, BOT_ID) && item.commit_id === head && !["PENDING", "DISMISSED"].includes(item.state))) return false;
  // Attempts are authenticated automation comments, never caller-supplied PR text.
  const requests = attempts.filter(item => item.head === head && Number.isFinite(item.time)).sort((a, b) => a.time - b.time);
  return requests.length >= 3 && requests.slice(1).every((item, index) => item.time - requests[index].time >= 20 * 60 * 1000) && now - requests.at(-1).time >= 20 * 60 * 1000;
}
function should_request_codex({ completed, findings, fallback, claudeConfigured, attempts, now }) {
  const last = [...attempts].sort((a, b) => b.time - a.time)[0];
  return !completed && !findings && !(fallback && claudeConfigured) && attempts.length < 3 && (!last || now - last.time >= 21 * 60 * 1000);
}
// A Codex review covers the difference from the base branch. After the base changes, its earlier results describe
// another change, so an approval counts only if it is later. Findings always count. Claude reviews only against main.
function current_evidence({ comments, reviews, events }) {
  const changes = events.filter(item => ["base_ref_changed", "automatic_base_change_succeeded"].includes(item.event));
  // An unreadable date counts as a change after every review.
  const changed = Math.max(0, ...changes.map(item => Date.parse(item.created_at) || Infinity));
  const outdated = (item, date) => changed > 0 && item.user?.id === BOT_ID && !(Date.parse(date) > changed);
  const approves = body => body.startsWith("<!-- codex-review-receipt:v1 -->") ? /Didn't find any major issues/.test(body)
    : body.startsWith("<!-- codex-pull-request-review-summary -->") && /"has_any_findings"\s*:\s*false/.test(body) && !/"has_unresolved_findings"\s*:\s*true/.test(body);
  return {
    comments: comments.filter(item => !(approves(item.body || "") && outdated(item, item.updated_at))),
    reviews: reviews.filter(item => !(item.state === "APPROVED" && outdated(item, item.submitted_at))),
  };
}
// Any workflow in this repository can comment as github-actions[bot], so the review text only
// points to a run. GitHub's own record of that run is the evidence: this workflow file, on the
// default branch, with an approval job named for this exact commit.
async function find_claude_approval({ head, reviews, repository, default_branch, get_run, list_jobs }) {
  const latest = reviews.filter(item => item.user?.login === "github-actions[bot]" && item.user?.type === "Bot" && item.commit_id === head && item.body?.startsWith("<!-- claude-fallback-review:v1 "))
    .sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at))[0];
  const run_id = Number(latest?.body.match(/^<!-- claude-fallback-review:v1 run=(\d+) head=[0-9a-f]{40} -->/)?.[1]);
  if (!run_id) return false;
  const run = await get_run(run_id);
  if (run.path?.split("@")[0] !== ".github/workflows/claude-review.yml" || run.head_branch !== default_branch ||
    run.head_repository?.full_name !== repository || !["workflow_run", "issue_comment", "workflow_dispatch"].includes(run.event) ||
    run.status !== "completed" || run.conclusion !== "success") return false;
  return (await list_jobs(run_id)).some(job => job.name === `Claude approval ${head}` && job.conclusion === "success");
}
function required_checks(checks, required = ["Required assurance"]) {
  const latest = new Map();
  for (const check of checks) {
    const key = `${check.app?.id}:${check.name}`;
    if (!latest.has(key) || latest.get(key).id < check.id) latest.set(key, check);
  }
  return required.every(name => {
    const check = latest.get(`15368:${name}`);
    return check?.status === "completed" && check.conclusion === "success";
  });
}
function eligible_branch(branch) { return /^(codex|feature|fix|bugfix|chore)\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(branch) && !/(^|\/)(tmp|temp|release|dependabot|renovate|automation)(\/|$)/.test(branch); }
function notification_sent(comments, automationId, marker) {
  const own = comments.filter(item => trusted(item.user, automationId) && item.body?.startsWith(marker));
  if (own.some(item => item.authentic !== true)) throw new Error("Existing App notification could not be authenticated; refusing a duplicate notice");
  return own.length > 0;
}
function notification_key(repo, pr, head, category, outcome) { return `<!-- votic-event:v1 ${repo}:${pr}:${head}:${category}:${outcome} -->`; }
async function authenticate_comments(github, owner, repo, number, comments) {
  const evidence = new Map();
  let cursor = null;
  do {
    const page = await github.graphql(`query($owner:String!,$repo:String!,$number:Int!,$cursor:String) {
      repository(owner:$owner,name:$repo) { pullRequest(number:$number) {
        comments(first:100,after:$cursor) { nodes { id body author { ... on Bot { id } ... on User { id } } editor { ... on Bot { id } ... on User { id } } lastEditedAt } pageInfo { hasNextPage endCursor } }
      } }
    }`, { owner, repo, number, cursor });
    const connection = page.repository.pullRequest.comments;
    if (!Array.isArray(connection.nodes) || connection.pageInfo.hasNextPage && !connection.pageInfo.endCursor) throw new Error("Incomplete comment authentication");
    for (const node of connection.nodes) evidence.set(node.id, node);
    cursor = connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null;
  } while (cursor);
  for (const comment of comments) {
    const node = evidence.get(comment.node_id);
    comment.authentic = Boolean(node && typeof comment.node_id === "string" && node.body === comment.body && typeof node.author?.id === "string" && node.author.id === comment.user?.node_id && (!node.lastEditedAt || node.editor?.id === node.author.id));
  }
}
module.exports = { evaluate_review, current_evidence, fallback_allowed, required_checks, eligible_branch, notification_key, authenticate_comments, codex_unavailable, request_attempts, find_claude_approval, should_request_codex, notification_sent, current_findings };
