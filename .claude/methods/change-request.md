# Method: Change Request

Front door for any requested change to the plugin's behavior — the common
on-ramp to actual implementation, whichever process ends up executing it.
(Loosely: SUP.10 Change Request Management — impact analysis and
authorization before a work product changes — feeding the same
Implementation sub-process that Feature and Bug investigation also feed.)

A Change Request never gets renamed or renumbered if it turns out to need
full Feature treatment — it stays the same CR, just routed through a
deeper process. There is no separate "Feature ticket" to convert it into.

| #  | Step                    | Role          | Instructions                                                                                                                                                                                                                                                                                                                                                                                     |
|----|-------------------------|---------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1  | Log the CR              | Product Owner | Create `CRS/CR-NNN.md` (next available number) with: Request (the user's ask, summarized), Status = Logged. Add a one-line entry to the Open table in `BACKLOG.md`.                                                                                                                                                                                                                              |
| 2  | Impact analysis         | Architect     | Classify **Low impact** (a self-contained, mechanical change — e.g. a string, a constant, a single well-understood call site, no new requirements or design decisions) or **High impact** (anything touching requirements, data model, multiple files/subsystems, or user-facing design tradeoffs). Record the classification and a one-line rationale in the CR file. Update Status = Analyzed. |
| 3a | Fast-track (low impact) | n/a           | No `PLAN.md` — step 2's impact analysis already is the plan for something this small; writing and reviewing a separate file is ceremony the change doesn't need. Implement directly, then follow `.claude/methods/implementation.md` from step 4 (build and deploy) onward. If this adds or amends a `REQ-NNN` in SPEC.md, run Feature steps 1b, 2 and 3 on it — consolidation and quality review, each posted item by item, then the user's approval of the verbatim before/after (**stop and wait**) — before implementing. If the change touches user-facing behavior traceable to a `REQ-NNN`, have Test Engineer add/update a `TEST_CASES.md` entry (same as Feature step 7), then Quality Auditor review it against the same criteria as Feature step 8, before closing. |
| 3b | Escalate (high impact)  | n/a           | Follow `.claude/methods/feature.md` from step 1, using the CR file as the origin record. Update the CR's Status = Escalated once Feature step 1 begins — the CR file stays open until the Feature's own wrap-up (Feature step 9) completes.                                                                                                                                                      |
| 4  | Close                   | Product Owner | Set Status = Done in the CR file. Move its row from the Open table to the Closed table in `BACKLOG.md` (do not delete it; earlier closed history is not backfilled).                                                                                                                                                                                                                                                                       |

## Process track (`PCR-NNN`)

A change to `CLAUDE.md` or `.claude/` is a process CR. Same steps, with
these differences:

- **Step 1** — the CR is `CRS/PCR-NNN.md` and its row goes in
  `BACKLOG.md`, both at the repo root (next available `PCR-` number;
  in a project thread the coordinator assigns it).
- **Step 2** — PMT Expert, not Architect, does the impact analysis:
  which files and steps change, and what else they interact with. No
  Low/High classification.
- **Step 3p** (replaces 3a/3b) — PMT Expert drafts the change on a
  branch, opens a PR, and presents the change to the user in a few
  plain sentences, ending "👍 = approve, and merge". **Stop and wait.**
  No SPEC.md, TEST_CASES.md, build or deploy. Approval is "done": run
  step 4 and merge, with no second ask (`implementation.md` step 10).
- **Step 4** — as above, on the root files.

## Notes

- Step 2's classification is a judgment call, not a checklist — when in
  doubt, treat it as high impact. Escalating unnecessarily costs a bit of
  process; fast-tracking something that needed real design costs rework
  and possibly a bad design decision.
- A Change Request whose impact analysis turns out to be wrong mid-flight
  (a "low impact" fast-track that turns out to need real design work) can
  still escalate — go back to step 2, reclassify, continue from 3b.
- Bug investigation does **not** route through this method for its own
  fix — see `bug-investigation.md` step 9: a confirmed root cause's Fix
  Proposal (in DIAGNOSTIC.md) already **is** the impact analysis this
  method's step 2 would otherwise produce, so it fast-tracks to
  Implementation directly without a separate `CRS/CR-NNN.md` file.
