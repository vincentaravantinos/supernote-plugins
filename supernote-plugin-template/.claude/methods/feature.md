# Method: Feature

| # | Step                     | Role                         | Instructions |
|---|--------------------------|------------------------------|--------------|
| 1 | Requirements engineering | Senior Requirements Engineer | Read SPEC.md. Check if the requested feature contradicts any existing requirements. If yes, challenge the user. If not, update SPEC.md to reflect the informal feature request formally. |
| 2 | Architect review         | Senior Architect             | Challenge the feature from a technical perspective: corner cases, hard constraints, scope that makes it simpler to implement safely. Propose simplifications if needed. **Stop and wait.** |
| 3 | Implement                | Senior Developer             | Follow `.claude/methods/implementation.md` from step 1. |
| 4 | Wrap up                  | Scribe                       | Follow steps 5–9 of `.claude/methods/implementation.md`. Also remove the feature from BACKLOG.md. |
