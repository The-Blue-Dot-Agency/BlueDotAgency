---
name: security-signoff
description: Run /cyber-security on the current branch's pull request and post the signed-off result that the `security-review` PR check reads.
---

# Security sign-off

Review the open pull request for the current branch with the `cyber-security` skill,
then post the result as a PR comment. The `security-review` check on GitHub passes only
when that comment names the PR's current head commit.

1. Confirm `gh auth status` works and `gh pr view --json number,headRefOid,baseRefName,url`
   finds a PR for this branch. Stop if there is none.
2. Confirm the working tree is clean and local `HEAD` equals the PR's `headRefOid`
   (`git fetch` first). If not, stop and ask the user to commit and push: a sign-off
   must cover exactly the commit GitHub will check.
3. Run `cyber-security` as a change review, check only: the diff
   `git diff origin/<base>...HEAD`, its callers, and config it touches (vercel.json
   headers/CSP, `api/`, consent gating, GHL forms, workflows). Include `npm audit`.
   Do not probe live URLs or submit forms or API calls.
4. Verdict: `fail` if any confirmed finding the PR introduces or worsens remains
   unresolved; otherwise `pass`. Candidates and hardening notes do not fail it.
5. Show the user the comment and verdict, then post it with
   `gh pr comment <number> --body-file <file>`. The comment leads with confirmed
   findings (location, impact, evidence, fix), then candidates, hardening and coverage,
   and ends with this line, exactly, on its own:

   ```
   security-review: <full 40-character headRefOid> <pass|fail>
   ```

Never include secrets or environment values in the comment. Any new push resets the
check, so sign off again after it.
