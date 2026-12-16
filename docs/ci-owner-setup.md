# Votic: remaining owner setup for PR #64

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

The Codex App reported the account's code-review usage limit. Open https://chatgpt.com/codex/cloud/settings/usage and https://chatgpt.com/settings/code-review . Wait for the allowance to reset, or explicitly authorize additional review credits in that account. No purchase or paid API request was made by this implementation.

After final CI succeeds and the implementation is ready, mark the draft ready (the automation never converts drafts automatically) and request a new independent review of the latest SHA:

```powershell
gh auth login --hostname github.com
gh pr ready 64 --repo Bmajor1997/Votic
gh pr comment 64 --repo Bmajor1997/Votic --body '@codex review'
```

A usage-limit message, completed-with-findings state or stale approval is not approval. The existing main workflow can be refreshed with Run workflow after the actual latest-commit Codex approval arrives.

## 3. Configure the automation GitHub App

Create an owner-controlled App at https://github.com/settings/apps/new . Use a unique name such as **Votic CI Automation**, set the homepage to the Votic repository and disable the webhook if the App is used only for installation tokens.

Repository permissions: **Contents: Read and write**, **Pull requests: Read and write**, **Issues: Read and write**. Metadata read is automatic. Do not grant Administration, bypass access or organization-wide repository access. Install it on **only Votic**. Generate/download its private key yourself; never paste it into chat, source code or workflow logs.

In Votic **Settings → Secrets and variables → Actions**, create:

- Variable `AUTOMATION_APP_ID`: the numeric App ID from the App's General page (not its client ID or installation ID).
- Secret `AUTOMATION_APP_PRIVATE_KEY`: the complete downloaded PEM private key.

With an owner-authenticated GitHub CLI, equivalent commands are:

```powershell
gh variable set AUTOMATION_APP_ID --repo Bmajor1997/Votic --body 'YOUR_NUMERIC_APP_ID'
Get-Content -Raw -LiteralPath 'C:\path\to\votic-ci-private-key.pem' | gh secret set AUTOMATION_APP_PRIVATE_KEY --repo Bmajor1997/Votic
```

The private key stays out of shell arguments and committed files. The pinned token action automatically resolves the App's slug and authenticated bot ID. No PAT is needed. The installation token is what lets newly created PRs start CI normally.

## 4. Optional independent Claude fallback

This is optional and requires separately authorized Anthropic **API** billing/model access. A personal chat subscription is not assumed to provide API credentials. Do not enable it until that API account's owner approves usage.

Create/install a **different** App, for example **Votic Claude Reviewer**, on only Votic. Give it **Pull requests: Read and write** and automatic Metadata read; no Contents write, Checks write, Actions write, Administration or bypass permission. A separate identity cannot approve PRs created by itself and cannot mint successful assurance checks.

Create these repository variables:

- `CLAUDE_REVIEW_APP_ID`: this second App's numeric ID.
- `CLAUDE_REVIEW_BOT_ID`: its numeric bot **user** ID. Obtain it with `gh api 'users/YOUR_APP_SLUG[bot]' --jq .id` after installing the App.
- `CLAUDE_REVIEW_MODEL`: an exact Messages API model ID that your Anthropic API account can use.
- `CLAUDE_FALLBACK_ENABLED`: `true`, only after the credentials and owner authorization are complete.

Create these repository secrets:

- `CLAUDE_REVIEW_APP_PRIVATE_KEY`: the second App's PEM key.
- `ANTHROPIC_API_KEY`: the approved Anthropic API key. Enter it directly into GitHub's secret form or use `gh secret set ANTHROPIC_API_KEY --repo Bmajor1997/Votic` and its secure interactive input. Never use EXPO_PUBLIC variables.

The trusted Claude workflow must first land on main through independent review. It will then dispatch only after authenticated Codex unavailability or to recheck its own outstanding fallback findings. No checkout, shell tools or production accounts are exposed to the model. Missing credentials, oversized/incomplete diffs, findings or unverifiable results keep merging blocked.

## 5. Native auto-merge and branch protection

Open **Settings → General → Pull Requests**, enable **Allow auto-merge**, then Save. An owner can instead run:

```powershell
gh api --method PATCH repos/Bmajor1997/Votic -F allow_auto_merge=true
```

Keep main protected. Under **Settings → Branches / Rules → Rulesets**, verify that **Required assurance** and **Review readiness** remain required, with GitHub Actions App ID **15368** as their source. Require resolved conversations and fresh results for new commits, apply protection to administrators, and retain existing force-push/deletion/bypass restrictions. Do not remove a required check just because its credential or runner is unavailable.

Enabling the repository feature does not merge PR #64. The controller enables native per-PR auto-merge only after current independent approval, successful applicable assurance and eligible mergeability.

## 6. Android and hosted runner requirements

The Android workflows provision NDK **27.1.12297006** and CMake **3.31.6**. Their preview artifacts use the existing explicitly opted-in verification signing. No production upload keystore or Google account is needed for emulator verification. Existing VOTIC_UPLOAD_* production signing requirements are unchanged.

A successful CI Android job must publish `android-verified-preview-<SHA>` after installing and exercising the actual bundled app. Diagnostic build artifacts alone do not prove smoke success. macOS runner acquisition failures are GitHub capacity issues: rerun the failed iOS job when capacity returns; do not remove or reduce iOS coverage.
