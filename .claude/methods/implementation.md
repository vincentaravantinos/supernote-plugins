# Method: Implementation

| #  | Step                         | Role             | Instructions                                                                                                                                                                                                                           |
|----|------------------------------|------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1  | Write PLAN.md                | Architect        | File-per-file changes, small scope. No redundant logic vs. the existing codebase. Proceed directly to step 2 — no review checkpoint here (the user reviews requirements/diagnostics upstream of this method, not the plan itself).      |
| 2  | Redundancy check             | Architect        | Verify the plan doesn't recreate existing logic. If it changes the plan, update PLAN.md. Proceed directly to step 3 — no review checkpoint here either.                                                                                 |
| 3  | Implement one step at a time | Developer        | For each PLAN.md step: implement only that step; mark it done in PLAN.md; re-read PLAN.md and state the next step before touching anything else.                 |
| 4  | Build and deploy             | n/a              | Follow `.claude/methods/build-and-deploy.md`.                                                                                                                                                                                          |
| 5  | Validate the implementation  | Test manager     | Comes up with ways to test the implementation. If the results are positive, move on to next step. Else, iterate on the previous steps as needed. If necessary switch to the bug investigation process, DO NOT just guess!                |
| 6  | Remove PLAN.md               | Technical Writer | Delete PLAN.md once the user confirms the work is done.                                                                                                                                                                                |
| 7  | Update CHANGES.md            | Technical Writer | Add a short entry describing what was done.                                                                                                                                                                                            |
| 8  | Update FEEDBACK.md           | Technical Writer | If a Ratta feedback item was discovered: add it, terse and paste-ready for r/Supernote_dev. Two formats only — doc request (one line) or bug (numbered repro steps + expected/observed). No heavy markdown. Skip if nothing to report. |
| 9  | Update DECISIONS.md          | Architect        | If a significant architectural decision was made: record date, the decision, alternatives considered and why they lost, the constraint that forced it. Skip if nothing to record.                                                      |
| 10 | Suggest commits              | Developer        | If this work fixes a bug whose investigation tried more than one hypothesis or fix, `bug-investigation.md` step 10 (prune) comes first — nothing is committed before it. Propose one or more git commits; split by concern (e.g. fix + docs in one commit; workflow/SDK_DOC updates in another). The user signaling the work is finished — "done", "wrap it", "it's a wrap", or any clear equivalent — is standing authorization to commit, push, **and merge** the work's PR into `main` without a separate confirmation, said at any point, not necessarily right at this step — proceed directly once said. In a project thread, the user's 👍 on a reply that asks "done?" counts as saying it (see CLAUDE.md, "👍 = yes"). Merge only if the PR has no conflicts and no failing checks; otherwise report and stop. A plain go-ahead on the commits themselves (e.g. "go", "yes") authorizes the commit but not the push or merge unless those were also explicitly asked about in the same exchange. Absent either, still wait for an explicit go-ahead before running `git commit`/`git push` or merging. |

## Note on review checkpoints

Per user direction (2026-08-03): this method's own steps (PLAN.md,
commits/push/merge) no longer stop for review — the user's real review
checkpoints are upstream, in the processes that feed Implementation:
Feature step 3 (requirements approval) and step 5 (architect review),
and bug-investigation.md step 7 (DIAGNOSTIC.md approval). Those remain
mandatory stops. Change-request.md's own fast-track (step 3a) is
unaffected either way, since it already skips PLAN.md.
