# Votic CI owner setup

The final-commit review workflow works with the built-in `GITHUB_TOKEN`; no new GitHub App or private key is required. It keeps authenticated current-commit Codex review, resolved conversations, and Required assurance. A dedicated automation App remains optional for automated PR creation and merge enablement. The historical PR #64 bootstrap notes below describe the original rollout.

## 1. Unblock the existing review workflow while this PR awaits merge

The signed-in GitHub run page for https://github.com/Bmajor1997/Votic/actions/runs/49887301764 shows the exact error: `GitHub restricts pull_request_target on public repositories by default. To allow the event trigger, configure an Actions policy.` No runner or repository script started.

PR #64 removes this event entirely. After merge, the trusted default-branch review controller wakes when Assurance is **requested** or **completed**, plus comments, schedule and manual dispatch. It never checks out PR code. This code cannot replace the workflow on main before its own independent review and protected merge.

To bootstrap the current main workflow without bypassing a required check:

1. Open https://github.com/Bmajor1997/Votic/actions/workflows/review-readiness.yml . Choose **Run workflow**, branch **main**, PR number **64**. Manual dispatch is the immediate workaround and does not require allowing `pull_request_target`.
2. Keep independent review and required checks enabled. A running workflow still correctly refuses readiness until the exact current commit has approval.
3. After this PR merges, Assurance requested/completed events start the updated controller automatically.

If automatic `pull_request_target` events are specifically needed before merge, an owner can instead open **Settings → Actions → Policies**, create an **Active** event policy scoped only to `.github/workflows/review-readiness.yml` in `Bmajor1997/Votic`, and allow that event while retaining all other restrictions. Confirm the denial disappears under **Actions → Policy insights**. Remove this temporary allowance after merge; retain `workflow_run` events. No policy change is needed for the recommended manual workaround.

Do not run the new privileged verifier from the PR branch to make it approve this implementation. Do not manually write a successful Review readiness check.

GitHub documentation: https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target and https://docs.github.com/en/actions/how-tos/administer/control-workflow-execution .

## 2. Restore independent Codex review

The Codex App reported the account's code-review usage limit. Open https://chatgpt.com/codex/cloud/settings/usage and https://chatgpt.com/settings/code-review . Wait for the allowance to reset, or explicitly authorize additional review credits in that account. No credits were purchased. Owner-requested Claude Code reviews used the existing signed-in subscription; the optional Anthropic API workflow has not been executed.

After final CI succeeds and the implementation is ready, mark the draft ready (the automation never converts drafts automatically) and request a new independent review of the latest SHA:

```powershell
gh auth login --hostname github.com
gh pr ready 64 --repo Bmajor1997/Votic
gh pr comment 64 --repo Bmajor1997/Votic --body '@codex review'
```

A usage-limit message, completed-with-findings state or stale approval is not approval. The existing main workflow can be refreshed with Run workflow after the actual latest-commit Codex approval arrives.

## 3. Optional automation GitHub App

Skip this section when using the built-in token for review checks and outcome notifications. Manual review requests and normal protected merges remain available. To enable the separate App-based automation, create an owner-controlled App at https://github.com/settings/apps/new . Use a unique name such as **Votic CI Automation**, set the homepage to the Votic repository and disable the webhook if the App is used only for installation tokens.

Repository permissions: **Contents: Read and write**, **Pull requests: Read and write**, **Issues: Read and write**, **Checks: Read and write**. Metadata read is automatic. Do not grant Administration, bypass access or organization-wide repository access. Install it on **only Votic**. Generate/download its private key yourself; never paste it into chat, source code or workflow logs.

In Votic **Settings → Environments**, create **ci-automation** and set **Deployment branches and tags → Selected branches and tags → Add rule → Branch → main**, with no tag rules. Do not use the broader protected-branches option. No required-reviewer approval is needed for this environment. Store `AUTOMATION_APP_PRIVATE_KEY` as an **environment secret**, not as a repository-wide secret; remove any repository-wide copy. The trusted default-branch review/PR controllers select this environment. A PR workflow requesting it must be denied by the main-only deployment rule.

In **Settings → Secrets and variables → Actions**, create the nonsecret App ID/slug variables:

- Variable `AUTOMATION_APP_ID`: the numeric App ID from the App's General page (not its client ID or installation ID).
- Variable `AUTOMATION_APP_SLUG`: the App slug from its settings URL.
- Variable `AUTOMATION_BOT_ID`: the numeric bot user ID returned by `gh api 'users/YOUR_APP_SLUG[bot]' --jq .id`.

With an owner-authenticated GitHub CLI, equivalent commands are:

```powershell
gh variable set AUTOMATION_APP_ID --repo Bmajor1997/Votic --body 'YOUR_NUMERIC_APP_ID'
gh variable set AUTOMATION_APP_SLUG --repo Bmajor1997/Votic --body 'YOUR_APP_SLUG'
$automationBotId = gh api 'users/YOUR_APP_SLUG[bot]' --jq .id
gh variable set AUTOMATION_BOT_ID --repo Bmajor1997/Votic --body $automationBotId
Get-Content -Raw -LiteralPath 'C:\path\to\votic-ci-private-key.pem' | gh secret set AUTOMATION_APP_PRIVATE_KEY --env ci-automation --repo Bmajor1997/Votic
```

The private key stays out of shell arguments and committed files. The pinned token action outputs the App's slug; the controller resolves its bot through GitHub users.getByUsername. Set the repository variable `AUTOMATION_APP_SLUG` to this App's slug (the App settings URL ends with the slug). Set `AUTOMATION_BOT_ID` to the numeric ID returned by `users/<slug>[bot]`. The Claude verifier resolves that bot identity and checks it against `AUTOMATION_BOT_ID`; shared github-actions[bot] comments cannot authorize fallback. No PAT is needed. The installation token is what lets newly created PRs start CI normally.

## 4. Optional independent Claude fallback

This is optional and requires separately authorized Anthropic **API** billing/model access. A personal chat subscription is not assumed to provide API credentials. Do not enable it until that API account's owner approves usage.

Create/install a **different** App, for example **Votic Claude Reviewer**, on only Votic. Give it **Pull requests: Read and write** and automatic Metadata read; no Contents write, Checks write, Actions write, Administration or bypass permission. A separate identity cannot approve PRs created by itself and cannot mint successful assurance checks.

Create these repository variables:

- `CLAUDE_REVIEW_APP_ID`: this second App's numeric ID.
- `CLAUDE_REVIEW_BOT_ID`: its numeric bot **user** ID. Obtain it with `gh api 'users/YOUR_APP_SLUG[bot]' --jq .id` after installing the App.
- `CLAUDE_REVIEW_MODEL`: an exact Messages API model ID that your Anthropic API account can use with structured JSON output (`output_config.format`).
- `CLAUDE_FALLBACK_ENABLED`: `true`, only after the credentials and owner authorization are complete.

Create environment **ci-reviewer** under **Settings → Environments**, select **Selected branches and tags → Add rule → Branch → main**, with no tag rules, and store these **environment secrets** there. Remove repository-wide copies. No required-reviewer approval is needed for this environment:

- `CLAUDE_REVIEW_APP_PRIVATE_KEY`: the second App's PEM key.
- `ANTHROPIC_API_KEY`: the approved Anthropic API key. Enter it directly into GitHub's secret form or use `gh secret set ANTHROPIC_API_KEY --env ci-reviewer --repo Bmajor1997/Votic` and its secure interactive input. Never use EXPO_PUBLIC variables.

The trusted Claude workflow must first land on main through independent review. It will then dispatch only after authenticated Codex unavailability or to recheck its own outstanding fallback findings. No checkout, shell tools or production accounts are exposed to the model. Missing credentials, oversized/incomplete diffs, findings or unverifiable results keep merging blocked.

## 5. Native auto-merge and branch protection

Open **Settings → General → Pull Requests**, enable **Allow auto-merge**, then Save. An owner can instead run:

```powershell
gh api --method PATCH repos/Bmajor1997/Votic -F allow_auto_merge=true
```

Keep main protected. Under **Settings → Branches / Rules → Rulesets**, verify that **Required assurance** and **Review readiness** remain required, with **Required assurance** sourced from GitHub Actions App ID **15368** and **Review readiness** sourced from GitHub Actions App ID **15368** when using the built-in token, or from your dedicated automation App if configured. The built-in token restores the original shared GitHub Actions check identity. Restrict workflow changes through code review; the shared identity cannot distinguish different workflows. A dedicated App remains an optional stronger check-source boundary. Require resolved conversations and fresh results for new commits, apply protection to administrators, and retain existing force-push/deletion/bypass restrictions. Do not remove a required check just because its credential or runner is unavailable.

Enabling the repository feature does not merge PR #64. The controller enables native per-PR auto-merge only after current independent approval, successful applicable assurance and eligible mergeability.

## 6. Android and hosted runner requirements

The Android workflows provision NDK **27.1.12297006** and CMake **3.31.6**. Their preview artifacts use the existing explicitly opted-in verification signing. No production upload keystore or Google account is needed for emulator verification. Existing VOTIC_UPLOAD_* production signing requirements are unchanged.

A successful CI Android job must publish `android-verified-preview-<SHA>` after installing and exercising the actual bundled app. Diagnostic build artifacts alone do not prove smoke success. macOS runner acquisition failures are GitHub capacity issues: rerun the failed iOS job when capacity returns; do not remove or reduce iOS coverage.


## Bootstrap constraint for this implementation PR

The currently deployed main-branch review policy recognizes only Codex, and the new authenticated Claude/App verifier is part of this unmerged PR. A local Claude Code review is useful independent analysis but cannot create a trusted approval under the existing main policy. To merge this implementation without bypassing review, restore Codex review on the connected account and obtain its current-SHA approval. After the protected merge deploys the verifier, run it on a test/current PR and use the GitHub Actions check source for built-in-token mode, or the dedicated App source if configured. Do not execute the new privileged PR-branch verifier to self-certify its own implementation or manually fabricate a successful check.

If organizational required workflows are available, additionally enforce Assurance from a trusted workflow source; status name plus the shared Actions App alone does not prevent a collaborator from supplying a different workflow. Keep existing native review and code-scanning protections enabled. This repository's connected App cannot administer these settings.


## Review-event and model boundaries

The trusted main controller also wakes after the no-privilege Review evidence changed signal and after Claude fallback review completes. Workflow-run and scheduled wake-ups reconcile all current open PRs, while targeted comment/manual runs can displace a pending sweep; other PRs then wait for the next scheduled or manual sweep. Thread resolution without a supported Actions event is reconciled by the scheduled sweep or manual main dispatch; native branch protection must continue requiring resolved conversations.

Claude fallback is opt-in AI review over untrusted diffs. Source can contain prompt-injection attempts. The App authenticates the reviewer identity and exact-SHA result; it does not prove the model's semantic judgment correct. A valid independent Claude approval can enable native auto-merge after required assurance and repository rules pass. Enable fallback only when accepting that review model. API output is constrained to a JSON schema with no tool execution; malformed, refused or incomplete output remains blocked.

Primary retry evidence uses at most three new App-authored request comments per head, with immutable GitHub creation timestamps separated by at least 20 minutes. Editing a previous mention did not retrigger the live Codex integration. Missing or unauthenticated request/notice history fails closed, preventing self-triggering comment loops.

Primary requests wait at least 21 minutes before posting a retry, leaving a one-minute runner-clock margin above the 20-minute authenticated server-history requirement. Main-push assurance concurrency is keyed by commit, so newer pending commits cannot evict another merged commit's APK build. Cancelled main runs do not emit a false APK-failure notice.

Primary request POSTs disable automatic retries; after an ambiguous response the next serialized sweep reads authenticated GitHub state before deciding whether another request is needed. If legacy duplicate or unspaced App request markers exist, an owner must inspect them and remove only the duplicate/malformed request comment, then rerun the trusted main workflow. Never delete actual review findings or approvals to force readiness. Notification and auto-merge errors are reported without changing an independently verified review verdict.
