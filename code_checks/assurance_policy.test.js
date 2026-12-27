import test from "node:test";
import assert from "node:assert/strict";
import policy from "../security/assurance-policy.cjs";
const valid = () => Object.fromEntries(["changes", "security", "mobile", "android", "ios", "browser", "motion", "functional-report"].map(job => [job, { result: "success", ...(job === "changes" ? { outputs: { mobile: "true", web: "true", motion: "true" } } : {}) }]));
test("applicable suites reject every non-success outcome including absent results", () => {
  for (const job of Object.keys(valid())) for (const result of ["skipped", "failure", "cancelled", "timed_out", undefined]) {
    const results = valid(); results[job].result = result;
    assert.throws(() => policy.enforce(results), undefined, `${job}: ${result}`);
  }
});
test("only explicitly non-applicable suites may skip; malformed outputs fail closed", () => {
  const results = valid(); results.changes.outputs = { mobile: "false", web: "false", motion: "false" };
  for (const job of ["mobile", "android", "ios", "browser", "motion"]) results[job].result = "skipped";
  assert.doesNotThrow(() => policy.enforce(results));
  for (const value of [undefined, "", "TRUE", true, null]) {
    results.changes.outputs.mobile = value; assert.throws(() => policy.enforce(results));
  }
});
test("shared, native, unknown application and tooling changes trigger relevant suites", () => {
  for (const path of ["apps/new-app/index.ts", "packages/shared/x.ts", "package-lock.json", "tsconfig.json", "security/x.py", "code_checks/x.js", ".github/workflows/x.yml"]) assert.deepEqual(policy.classify_paths([path]), { mobile: true, web: true, motion: true });
  assert.deepEqual(policy.classify_paths(["apps/mobile/modules/a/android/x.kt"]), { mobile: true, web: false, motion: false });
  assert.deepEqual(policy.classify_paths(["apps/mobile/src/motion/x.ts", "app_parts/x.js"]), { mobile: true, web: true, motion: true });
  assert.deepEqual(policy.classify_paths(["docs/readme.md"]), { mobile: false, web: false, motion: false });
  assert.deepEqual(policy.classify_paths([], "push"), { mobile: false, web: false, motion: false });
  for (const ref of [undefined, "", "--help", "0".repeat(40)]) assert.throws(() => policy.changed_paths(ref, "a".repeat(40)));
});

test("the gate cross-checks outputs against an independent classification", () => {
  const results = valid(); results.changes.outputs.mobile = "false";
  assert.throws(() => policy.enforce(results, { mobile: true, web: true, motion: true }), /independent classification/);
});
test("real git comparisons include deleted and renamed old paths and reject missing commits", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, mkdirSync, writeFileSync, renameSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "votic-paths-"));
  const previous = process.cwd();
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  try {
    process.chdir(dir); git("init");
    mkdirSync("apps/mobile", { recursive: true }); mkdirSync("docs"); mkdirSync(".github");
    writeFileSync("apps/mobile/old file.ts", "original"); writeFileSync(".github/config.yml", "original");
    git("add", "."); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.com", "commit", "-m", "before");
    const base = git("rev-parse", "HEAD");
    renameSync("apps/mobile/old file.ts", "docs/new.md"); rmSync(".github/config.yml");
    git("add", "-A"); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.com", "commit", "-m", "after");
    const head = git("rev-parse", "HEAD"), paths = policy.changed_paths(base, head);
    assert.ok(paths.includes("apps/mobile/old file.ts")); assert.ok(paths.includes("docs/new.md")); assert.ok(paths.includes(".github/config.yml"));
    assert.deepEqual(policy.classify_paths(paths), { mobile: true, web: true, motion: true });
    assert.throws(() => policy.changed_paths("a".repeat(40), head));
  } finally { process.chdir(previous); rmSync(dir, { recursive: true, force: true }); }
});

test("post-merge APK is mandatory even for documentation changes, without changing iOS eligibility", () => {
  const results = valid(); results.changes.outputs = { mobile: "false", web: "false", motion: "false" };
  for (const job of ["mobile", "android", "ios", "browser", "motion"]) results[job].result = "skipped";
  assert.throws(() => policy.enforce(results, undefined, "push"), /android/);
  results.android.result = "success";
  assert.doesNotThrow(() => policy.enforce(results, undefined, "push"));
});


test("unclassified needs and missing expected jobs cannot silently pass assurance", () => {
  for (const result of ["success", "failure", "cancelled", "timed_out", "skipped"]) {
    assert.throws(() => policy.enforce({ ...valid(), new_security_job: { result } }), /Unclassified assurance job/);
  }
  const incomplete = valid(); delete incomplete.security;
  assert.throws(() => policy.enforce(incomplete), /Unverified security/);
});
