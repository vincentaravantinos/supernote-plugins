# Method: Feature

Entered only from Change Request step 3b (high-impact classification) —
see `.claude/methods/change-request.md`. Not a directly selectable process.

| # | Step                     | Role                  | Instructions                                                                                                                                                                               |
|---|--------------------------|-----------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1 | Requirements engineering | Requirements Engineer | Read SPEC.md. Check if the requested feature contradicts any existing requirements. If yes, challenge the user. If not, update SPEC.md to reflect the informal feature request formally.   |
| 2 | Architect review         | Architect             | Challenge the feature from a technical perspective: corner cases, hard constraints, scope that makes it simpler to implement safely. Propose simplifications if needed. **Stop and wait.** |
| 3 | Implement                | n/a                   | Follow `.claude/methods/implementation.md` from step 1.                                                                                                                                    |
| 4 | Wrap up                  | Product Owner         | Close the originating CR per `.claude/methods/change-request.md` step 4 (Status = Done, move its row to BACKLOG.md's Closed table). There is no separate feature entry — the CR row was the only tracking artifact throughout.                                                        |
