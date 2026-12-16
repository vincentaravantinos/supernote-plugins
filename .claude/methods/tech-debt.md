# Method: Tech debt

Runs early after a release is published, on `main`, one app at a time.
It finds structural debt without touching code: each accepted finding
becomes a `CR-NNN`, worked like any other change, and the next release's
full test run covers it. Never run it while a release is being cut.

| # | Step              | Role          | Instructions |
|---|-------------------|---------------|--------------|
| 1 | Coherence review  | Architect     | Read the code as a whole. Does it read as one design, not a pile of patches? List findings, each with the change it calls for and what it would touch. **Stop and wait.** |
| 2 | Duplication audit | Architect     | Scan for duplicated or near-duplicated logic: shared helpers to extract, copy-paste drift to fix, code copied from the template that other apps also carry (say which). List findings as in step 1. **Stop and wait.** |
| 3 | Log the CRs       | Product Owner | For each finding the user accepts, log a `CR-NNN` per `.claude/methods/change-request.md` step 1 (in a project thread, the coordinator assigns the numbers and starts one thread per CR). Rejected findings are dropped; record why in DECISIONS.md if the reason is non-obvious (switch to Architect). Nothing is implemented in this process. |
