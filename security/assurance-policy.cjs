const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const scopes = ["mobile", "web", "motion"];
function classify_paths(paths, event = "pull_request") {
  const result = Object.fromEntries(scopes.map(scope => [scope, false]));
  if (["schedule", "workflow_dispatch"].includes(event)) return Object.fromEntries(scopes.map(scope => [scope, true]));
  for (const path of paths) {
    if (typeof path !== "string" || !path || path.includes("\\") || path.startsWith("/") || path.split("/").includes("..")) throw new Error("Invalid changed path");
    if (/^(docs\/|store\/)|\.md$/.test(path) && !/^(apps|packages|security|code_checks|\.github)\//.test(path)) continue;
    if (path.startsWith("apps/mobile/")) {
      result.mobile = true;
      if (path.startsWith("apps/mobile/src/motion/")) result.motion = true;
    } else if (path.startsWith("apps/motion-studio/")) result.motion = true;
    else if (/^(admin|app_parts|browser_checks)\/|^votic_|^browser_check_settings|^[^/]+\.(css|html)$/.test(path)) result.web = true;
    else for (const scope of scopes) result[scope] = true; // Shared, new and ambiguous paths fail safe.
  }
  return result;
}
function changed_paths(base, head) {
  const sha = /^[0-9a-f]{40}$/;
  if (!sha.test(base || "") || !sha.test(head || "") || /^0+$/.test(base)) throw new Error("Invalid comparison references");
  for (const ref of [base, head]) execFileSync("git", ["cat-file", "-e", `${ref}^{commit}`]);
  // No rename folding: both the deleted old path and added new path must be classified.
  return execFileSync("git", ["diff", "--no-renames", "--name-only", "-z", base, head], { encoding: "utf8" }).split("\0").filter(Boolean);
}
function enforce(results, independent, event = "pull_request") {
  if (!results || results.changes?.result !== "success") throw new Error("Change detection did not succeed");
  const outputs = results.changes.outputs;
  for (const scope of scopes) if (!["true", "false"].includes(outputs?.[scope])) throw new Error(`Invalid change output: ${scope}`);
  if (independent) for (const scope of scopes) if (outputs[scope] !== String(independent[scope])) throw new Error(`Change output disagrees with independent classification: ${scope}`);
  const expected = { changes: true, security: true, mobile: outputs.mobile === "true", android: outputs.mobile === "true" || event === "push", ios: outputs.mobile === "true", browser: outputs.web === "true", motion: outputs.motion === "true", "functional-report": true };
  for (const job of Object.keys(results)) if (!Object.hasOwn(expected, job)) throw new Error(`Unclassified assurance job: ${job}`);
  for (const [job, required] of Object.entries(expected)) {
    const outcome = results[job]?.result;
    if (required ? outcome !== "success" : !["success", "skipped"].includes(outcome)) throw new Error(`Unverified ${job}: ${outcome}`);
  }
  return expected;
}
if (require.main === module) {
  if (process.argv[2] === "changes") {
    const result = classify_paths(["schedule", "workflow_dispatch"].includes(process.env.EVENT) ? [] : changed_paths(process.env.BASE, process.env.HEAD), process.env.EVENT);
    fs.appendFileSync(process.env.GITHUB_OUTPUT, scopes.map(scope => `${scope}=${result[scope]}`).join("\n") + "\n");
  } else {
    enforce(JSON.parse(process.env.RESULTS), classify_paths(["schedule", "workflow_dispatch"].includes(process.env.EVENT) ? [] : changed_paths(process.env.BASE, process.env.HEAD), process.env.EVENT), process.env.EVENT);
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, "All applicable assurance jobs succeeded. Non-applicable suites were verified against validated change outputs.\n");
  }
}
module.exports = { classify_paths, changed_paths, enforce };
