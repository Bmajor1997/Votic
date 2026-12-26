# Votic CI/CD automation

Baseline: `7f060d2e25c1b5822c4652148d96eeed28ced72a` (fetched from origin/main on 2026-12-16). No AGENTS.md was present in this checkout or its applicable workspace parents. Existing edits in the separate Votic-redesign checkout were preserved.

## Gates and trusted execution

`Required assurance` recomputes the changed paths independently in the final job, validates all three boolean outputs, compares them with change detection, and requires every applicable job to succeed. Missing references, outputs and job outcomes fail closed. Git uses NUL-delimited paths and disables rename folding so both sides of moves are classified. Unknown application directories, packages, root configuration and tooling run the broad suites. Clearly isolated application changes retain path-based coverage. Android runs for every main push, including documentation changes, using the existing reusable assurance build. The iOS workflow and its mobile applicability condition are unchanged.

`Review readiness` is written only by the trusted main-branch workflow using the dedicated automation App. After deployment, bind this required check to that App ID. There is no PR checkout in any privileged controller. Policies are mirrored inline to avoid executing PR code with write credentials; regression tests assert the inline code matches the tested source.

Codex is primary. An authenticated, current, completed no-findings Codex state or an authorized formal APPROVED review can count. Completion alone, COMMENTED reviews, arbitrary reactions and owner-written receipts cannot approve. REST author IDs are verified; GraphQL authenticates summary bodies and their editors, so edits by a different identity cannot create approval. Latest-commit approval and outstanding findings are separate requirements. Unresolved conversations and the latest outstanding changes-requested review from either authorized bot block merging, including across subsequent commits. Review verification rereads the PR head after API reads.

Primary review requests use at most three fresh authenticated App comments per commit, spaced by immutable creation timestamps at least 20 minutes apart. The final request waits another 20 minutes before fallback becomes eligible. A separately authenticated, contemporaneous Codex quota notice paired with a failed state for the exact commit also permits fallback. Actual Codex findings continue to block. Editing a request did not retrigger the live integration, so retries create genuine requests rather than editing mentions.

When Codex reports that it is out of usage, Claude Code reviews the commit with read-only file tools and a read-only GitHub token. Review readiness accepts the result only from a successful run of `claude-review.yml` on main for that exact commit. See [REVIEW_FALLBACK.md](REVIEW_FALLBACK.md).

## Owner configuration required

The following settings are prerequisites, not implemented secrets:

1. Create/install an automation GitHub App on **Votic only**. Give it Contents read/write, Pull requests read/write, Issues read/write and Checks read/write; do not grant Administration or bypass privileges. Set repository variables `AUTOMATION_APP_ID`, `AUTOMATION_APP_SLUG`, `AUTOMATION_BOT_ID`, and put `AUTOMATION_APP_PRIVATE_KEY` in main-only environment `ci-automation`. Its token creates PRs and primary review requests and enables native auto-merge, so resulting events can start CI. Its App slug output resolves the authenticated bot ID automatically.
2. For the Claude fallback, add the token described in [REVIEW_FALLBACK.md](REVIEW_FALLBACK.md). Without it, the review run fails and Review readiness stays closed.
3. Enable **Settings → General → Pull Requests → Allow auto-merge**. It was **false** during inspection. The connector cannot modify repository settings. An authorized owner can also run `gh api --method PATCH repos/Bmajor1997/Votic -F allow_auto_merge=true`.
4. Retain required checks **Required assurance** and **Review readiness**, with Required assurance sourced from GitHub Actions App ID 15368 and Review readiness sourced from the dedicated automation App ID after the trusted controller is deployed. The initial branch API confirmed the older shared-Actions requirements; the owner must migrate the review-check source without disabling protection. Full branch-protection reads returned 403 for the connected integration; rulesets returned an empty list. An owner must verify main's protection also requires conversation resolution, applies to administrators, disallows bypass/force pushes, and evaluates fresh checks on new commits. Do not weaken or remove protections to activate automation.
5. Confirm Codex automatic code review is enabled for Votic and that the authorized bot ID remains 199175422. Confirm the automation App's generated PR actually starts Assurance and the trusted review controller after these workflows land on main. There were no unnecessary test PRs or cross-repository credential transfers.

GitHub documentation on workflow-generated events: https://docs.github.com/en/actions/concepts/security/github_token . Credentials must be environment secrets in main-only environments `ci-automation` and `claude-review`, never EXPO_PUBLIC variables.

## Branch and merge lifecycle

Eligible prefixes are codex/, feature/, fix/, bugfix/ and chore/. Main, release, temporary and automation branches are excluded. A minimal unprivileged push signal wakes an API-only main-branch controller. It serializes PR creation, reuses any existing open main-targeted PR, checks for actual changes and creates a draft using the latest commit's subject. It never marks drafts ready. Mark a completed implementation ready to enter automatic review/merge eligibility.

The review controller checks the current GitHub Actions Required assurance result, superseding old runs by check ID. It enables GitHub native auto-merge only after authorized approval, conversation resolution, current assurance success and PR eligibility. It never directly merges, forces a push, overrides rules, dismisses reviews or resolves conversations. Native protection is reevaluated at merge time, including when new commits arrive between verification and the native auto-merge request. API verification failures produce a failed check; transient GitHub requests use three bounded retries.

## Android artifacts

The existing assurance Android job builds a standalone, explicitly marked, debug-signed preview with bundled JavaScript, native analysis, native unit tests and emulator smoke checks. APK ZIP inspection checks the bundle and generated Expo configuration; functional smoke exercises the existing prepared onboarding answer, preview entry, system file picker, local UTF-8 text import, reader and return navigation. It does not use real accounts, backend credentials, paid AI or production data. UI readiness/timeouts detect blank or unresponsive screens; native/JS fatal logs fail the run. The one-time Quickstep launcher recovery remains unchanged. Diagnostics are retained on failure.

Only a successful verification publishes `android-verified-preview-<commit>` with commit, version, SHA-256 and profile metadata. The separate always-uploaded CI evidence artifact is diagnostic and does **not** imply verification. Main builds are not cancelled by a later main push. No identical second post-merge APK build was added. The manual phone APK workflow remains available. The production AAB workflow validates the actual bundled public configuration and preview isolation without adding another compilation. Private production signing remains required; unmarked native release builds must explicitly use the production profile. Nothing uploads to Google Play.

## Notifications and limitations

Trusted workflow results generate concise GitHub-native PR comments for review outcomes, unresolved findings, check failures/recovery, exhausted reviewer availability and verified/failed post-merge APK delivery. Successful APK notices link the actual verified artifact. They do not imply that email delivery is guaranteed. Notification markers include repository, PR, commit, category and meaningful outcome. Repository-wide review concurrency serializes deduplication; reruns reuse persisted authenticated markers. Multiple findings/check failures are grouped. Notification failure cannot turn a failed review into approval. GitHub API requests retry transient errors; another scheduled reconciliation can retry an absent marker.

GitHub can independently notify about new PRs, the initial review request, external Codex reviews, workflow failures, edited mentions and native merges. Workflows cannot guarantee exactly two emails, suppress users' subscriptions, or guarantee delivery. GitHub controls delivery according to each recipient's settings. A normal head gets one fresh Codex request. Unavailable-service retries use at most three genuinely new requests per head, spaced by authenticated GitHub creation timestamps, because editing a prior mention did not retrigger the live integration. Authentication failures block duplicate requests and duplicate outcome notices. A passed review/check notice and a verified APK notice are the intended normal outcome comments.

## Relish comparison

Bmajor1997/Relish redirects to Bmajor1997/Revel. Inspected commit: `c70462244157a9e0c12bfe0893db65da956133c4`. Scheduled Final commit review run 49840795224 succeeded; a recent pull_request_target run 49806809584 had startup_failure, so scheduled success does not establish all triggers are operational. Its fallback accepted an OWNER-authored Claude receipt without independently authenticating Claude execution or Codex unavailability. That receipt rule was not reused. Its existing Android workflows were inspected; this implementation reuses Votic's already integrated assurance build instead of assuming Relish's build/signing configuration is transferable.

## Initial validation on Windows (superseded by the follow-up below)

- Focused assurance/review/configuration policy regressions passed, including real git rename/delete comparisons and independent gate recomputation.
- All 754 mobile component/integration tests passed in 87 suites using an explicit Windows-compatible testMatch override. The default Jest command discovered no tests because its rootDir pattern contains Windows separators.
- Mobile Vitest: 576 passed, 1 failed in unmodified patternDependencies.test.ts because a dependency returns backslashes on Windows. Focused API/configuration/RevenueCat/entitlement/usage rerun: 53 passed.
- Final broad backend run: 352 passed, 2 failed, 5 skipped (359 tests). The two remaining failures match the baseline environment failures. Additional final focused policy regressions also passed.
- Four original backend failures reproduced on a clean baseline archive. The two date-dependent audit fixtures were corrected to inject a fixed pre-expiry clock; a new expiry regression proves the actual expired exceptions still block. Deployment-shell execution and snapshot ACL tests are Windows/sandbox limitations.
- Six native playback unit tests passed. Android release compilation was attempted and failed in Reanimated's CMake/Ninja regeneration (`build.ninja` still dirty after 100 tries); no new APK was produced locally, so final APK and functional emulator behavior remain unverified.
- Packaged-artifact regression tests passed. Existing screen classifier tests passed, but POSIX fake-adb shell scenarios could not run in this sandbox: Git Bash fails to initialize an MSYS named object (access denied). Their Linux CI execution remains mandatory.
- Actionlint and offline Zizmor passed. Root ESLint/HTML/CSS checks passed; mobile typecheck and ESLint passed. Changed mobile source files passed Prettier. Whole-directory formatting encountered generated native files/Gradle lock files; these build outputs are not committed.
- The unchanged mobile production vulnerability gate currently blocks cross-spawn, minimatch and ws. Existing vulnerability exceptions expired on 2026-12-15. No exception was extended and no vulnerability gate was bypassed.

Independent live review, App credentials, native auto-merge activation, Linux Android compilation/emulator validation, notification delivery and a post-merge artifact still require live verification. This implementation must not self-certify those stages or merge while required checks are missing or failed.

## First live implementation PR

Draft implementation PR: https://github.com/Bmajor1997/Votic/pull/64 . Initial implementation commit: f3ba71259538bac1003f774b6c193736eea9fcd1 (superseded after live quota-schema regression). Assurance started successfully: https://github.com/Bmajor1997/Votic/actions/runs/49886205769 . The existing main-branch Final commit review pull_request_target run failed at startup: https://github.com/Bmajor1997/Votic/actions/runs/49886205684 . Public/API metadata did not expose the startup cause; detailed authenticated logs/owner inspection are needed.

Independent Codex review was requested. The authenticated Codex integration explicitly reported its code-review usage limit and did not complete review. No approval was fabricated. Live quota output showed status=failed with both findings flags=true; the policy now recognizes only that authenticated quota-specific failure condition, with regression tests, rather than treating it as a legitimate completed finding or as approval. Claude credentials remain unconfigured/unverified. This PR remains blocked and no merge or post-merge APK is claimed.

Live Linux CI on the initial implementation passed all 361 backend tests, the browser suite, motion preview, dependency review and JavaScript CodeQL. Security remained blocked by existing vulnerable lockfile entries and expired exceptions (including cross-spawn, minimatch, ws and other OSV findings across mobile/motion/remotion). The online workflow linter also found that the moving setup-node v7 tag no longer matched existing version comments. Those comments now identify the verified immutable pin's exact v7.1.0 tag; no action SHA or iOS coverage changed. Offline lint alone cannot detect moving-tag metadata drift, so the live result is recorded separately.


Owner setup and remaining external prerequisites are documented in [ci-owner-setup.md](ci-owner-setup.md). The follow-up replaces the restricted pull_request_target trigger with trusted Assurance workflow_run events, pins Android CMake 3.31.6 before Expo project evaluation, and upgrades vulnerable dependencies with compatibility adapters while retaining the seven-day cooldown.


## CI failure follow-up

The follow-up patches the dependency findings without extending exceptions, upgrades six eligible Expo patch versions, retains supported Reanimated/worklets versions, and removes three complexity regressions without changing thresholds. Fresh Linux CI passed all 87 component suites, the Expo compatibility check, and the complexity guard. OSV reports no issues; the React Native production audit passed with zero vulnerabilities. The remaining formatting failure came from CRLF introduced by publishing one file; it is normalized to LF.

Linux Android compilation in the prior run succeeded, but raw Hermes string storage caused false private-key matches across concatenated icon names. The verifier now scans the complete decoded string table and fails closed on decoder errors. Tests compile a real-looking fixture key into Hermes and confirm rejection. A local release APK compiled successfully and passed the corrected verifier; functional emulator success still requires CI evidence.

The fresh web security job passed OSV but Docker Hub returned HTTP 429 before Semgrep could start. Pinned image pulls now retry three times with bounded delays; scan failures are never retried or ignored. GitHub refuses a failed-job rerun while its containing run is still active.

The authenticated review startup error is the public-repository pull_request_target policy restriction. The replacement trigger becomes active only after protected merge; use manual dispatch of the existing main workflow meanwhile. See [owner setup](ci-owner-setup.md) for exact credentials and settings. These observations do not claim all CI, independent review, or artifact smoke verification has passed.


## Independent Claude review and functional smoke follow-up

At the owner's request, the installed, authenticated Claude Code CLI reviewed supplied public source changes with tools and MCP disabled. It requested changes; this was not converted into a GitHub approval. Fixes use stable GraphQL/REST node IDs, accept attempt history only from a verified dedicated App bot, fail closed on unverifiable existing requests, reject unknown assurance jobs, preserve Claude follow-up authorization, separate review-job and one-shot notification concurrency, restrict outcome notifications to completed runs, and retry failed Claude dispatches within a three-run budget. The trusted controller writes review readiness through the dedicated App; its private key must be confined to a main-only environment.

CI run 49899610895 passed all non-native jobs, Android compilation, native lint/analysis and packaged Hermes verification. The emulator launched the app, then failed because the first-run exploration dialog covered the Add document control. Captured XML and screenshot confirmed the cause. The smoke driver now selects the existing "I'll explore on my own" action; import and reader assertions remain mandatory. iOS was cancelled after 15 minutes without acquiring a runner, not by a compilation failure. The corrected commit must run these stages again.

The secondary review's production URL and signing-secret comparison gaps are covered by stronger artifact validation and passing the actual signing values into that verification step. The existing job-level production/preview profiles and public configuration are explicit; no signing bypass was introduced. PostCSS 8.5.34 and lru-cache 11.5.4 align the dependency constraints and lockfile; both satisfy the seven-day cooldown. Registry signature verification passed for 1116 packages, with 248 verified attestations, including the registry-provided provenance path for the newly introduced 2g dependency. OSV reports no issues across all four lockfiles.

A local Claude review is independent analysis but does not satisfy the existing main-branch Codex-only bootstrap gate. The owner setup guide explains that deployment constraint and the separate App/API requirements; this implementation does not manufacture readiness or bypass the existing rule.


A further controller pass adds literal trusted-main guards for scheduled events, a no-privilege signal for formal review/readiness changes, full-state reconciliation on coalesced wake-ups, continued bounded Codex attempts when Claude is unconfigured, App-authenticated outcome deduplication and provider-level structured JSON output. Pull-request code receives no App key or privileged token. Claude review is explicitly opt-in and does not prove semantic correctness; branch protection and actual required CI remain mandatory. The owner requested no further review before the scheduled 5:40 PM Eastern follow-up.


Review reconciliation isolates per-PR failures: a failed API read, unauthenticated history or check-write failure leaves that PR blocked, while later PRs are still processed. The run reports the aggregated failures after the sweep. Targeted comment/manual runs may displace a pending all-PR sweep; remaining PRs wait for the next scheduled or manual sweep.
