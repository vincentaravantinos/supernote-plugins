# Method: Feature

Entered only from Change Request step 3b (high-impact classification) —
see `.claude/methods/change-request.md`. Not a directly selectable process.

| # | Step                          | Role                  | Instructions                                                                                                                                                                               |
|---|-------------------------------|-----------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1 | Requirements engineering      | Requirements Engineer | Read SPEC.md. Check if the requested feature contradicts any existing requirements. If yes, challenge the user. If not, update SPEC.md to reflect the informal feature request formally, giving each new/changed atomic behavior a `REQ-NNN` id. |
| 2 | Requirements quality review   | Quality Auditor       | Review every `REQ-NNN` touched in step 1 against the criteria in `roles.md` (user-testable, no implementation detail, atomic, non-redundant). If any fail, send back to step 1 for rewrite and re-review. Only proceed once every touched `REQ-NNN` passes. |
| 3 | Architect review              | Architect             | Challenge the feature from a technical perspective: corner cases, hard constraints, scope that makes it simpler to implement safely. Propose simplifications if needed. **Stop and wait.** |
| 4 | Implement                     | n/a                   | Follow `.claude/methods/implementation.md` from step 1.                                                                                                                                    |
| 5 | Write test cases              | Test Engineer         | Add or update `TEST_CASES.md` entries tracing to every `REQ-NNN` touched in step 1. Steps 4 and 5 both derive independently from step 1's requirements (and step 3's review) — neither depends on the other's output, so they *can* run in parallel (e.g. as separate agents) rather than sequentially. Not exploited by default here — sequential is simpler to review — but the process doesn't require it. |
| 6 | Wrap up                       | Product Owner         | Close the originating CR per `.claude/methods/change-request.md` step 4 (Status = Done, move its row to BACKLOG.md's Closed table). There is no separate feature entry — the CR row was the only tracking artifact throughout.                                                        |
