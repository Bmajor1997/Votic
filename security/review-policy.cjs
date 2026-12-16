const BOT_ID = 199175422;
function trusted(user, id) { return Number.isSafeInteger(id) && id > 0 && user?.id === id && user?.type === "Bot"; }
function codex_state(comments) {
  const summaries = comments.filter(item => trusted(item.user, BOT_ID) && item.authentic === true && item.body?.startsWith("<!-- codex-pull-request-review-summary -->"))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || b.id - a.id);
  if (!summaries.length) return null;
  const match = summaries[0].body.match(/<!-- codex-review-state:v1 ([\s\S]*?) -->/);
  if (!match) return null;
  try { return JSON.parse(match[1]).code_review || null; } catch { return null; }
}
function codex_unavailable({ head, comments, reviews }) {
  const state = codex_state(comments);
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
function evaluate_review({ head, comments, reviews, threads, claudeId = 0, fallback = false }) {
  validate_review_evidence(comments, reviews, threads);
  const state = codex_state(comments);
  const current = state?.commit_sha === head;
  const latest = id => reviews.filter(item => trusted(item.user, id) && item.commit_id === head)
    .sort((a, b) => b.id - a.id)[0];
  const codex = latest(BOT_ID), claude = latest(claudeId);
  const outstanding = id => reviews.filter(item => trusted(item.user, id)).sort((a, b) => b.id - a.id)[0]?.state === "CHANGES_REQUESTED";
  const unresolved = threads.filter(thread => thread.isResolved !== true).length;
  const unavailable = codex_unavailable({ head, comments, reviews });
  const findings = (current && !unavailable && summary_findings(state)) || outstanding(BOT_ID) || outstanding(claudeId);
  const clean = clean_summary(state, current);
  const codexApproved = clean || codex?.state === "APPROVED";
  const claudeApproved = fallback && claude?.state === "APPROVED";
  const reviewer = approved_reviewer(codexApproved, claudeApproved);
  const completed = Boolean(reviewer) && !findings;
  const reasons = [];
  if (!completed) reasons.push("An authorized reviewer must explicitly approve this exact commit without unresolved findings.");
  if (unresolved) reasons.push(`${unresolved} review conversation(s) still need resolution.`);
  return { completed, ready: completed && unresolved === 0, reasons, reviewed: completed ? head : state?.commit_sha || null, unresolved, reviewer, findings: Boolean(findings) };
}
function claude_followup(reviews, head, claudeId) {
  const history = reviews.filter(item => trusted(item.user, claudeId)).sort((a, b) => b.id - a.id);
  const latest = history[0];
  if (latest?.state === "CHANGES_REQUESTED") return latest.commit_id !== head;
  return latest?.state === "APPROVED" && latest.commit_id === head && history.slice(1).some(item => item.state === "CHANGES_REQUESTED" && item.commit_id !== head);
}
function request_evidence(comments, head, automationId) {
  const candidates = comments.filter(item => trusted(item.user, automationId) && item.body?.startsWith(`<!-- votic-review-request:v2 ${head} `));
  if (candidates.some(item => item.authentic !== true)) throw new Error("Existing automation request could not be authenticated; refusing a duplicate request");
  if (candidates.length > 1) throw new Error("Ambiguous automation request history");
  return candidates[0];
}
function fallback_allowed({ head, comments, reviews, attempts, now, claudeId = 0 }) {
  const state = codex_state(comments);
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
function should_dispatch_claude(runs, number, head) {
  const relevant = runs.filter(run => run.display_title === `Claude review PR ${number} at ${head}`);
  return relevant.length < 3 && !relevant.some(run => run.status !== "completed" || run.conclusion === "success");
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
module.exports = { evaluate_review, fallback_allowed, required_checks, eligible_branch, notification_key, authenticate_comments, codex_unavailable, request_evidence, should_dispatch_claude };
