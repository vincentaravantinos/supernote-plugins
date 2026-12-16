# Method: Bug lifecycle

Bug file management operations. Each step is triggered at a specific moment
during a bug investigation, not sequentially. (Loosely: ~ASPICE SUP.9
Problem Resolution Management's record states — Open ~ "recorded and under
analysis," Parked ~ "analysis suspended, not abandoned," Closed ~ "resolved
and verified.")

| # | Trigger                          | Step  | Role            | Instructions                                                                                                                                                                                                                                                            |
|---|----------------------------------|-------|-----------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1 | New bug reported                 | Open  | Triage Engineer | Scan `BUGS/` for a matching symptom. If found, load it and resume from its "Next step". If not, create `BUGS/B-NNN.md` (next available number) with: Symptom, Status = Pending, Hypothesis (Root cause, if found in the code), Evidence, Instrumentation, Next step. Add a one-line entry to the Open table in `BACKLOG.md`. |
| 2 | Switching away mid-investigation | Park  | Triage Engineer | Update the bug file with the latest hypothesis, evidence, instrumentation, and next step before switching. Set Status = Parked. Do not rely on conversation context surviving. When the user says to park it, that also authorizes commit, push and merge of the tracking change — no second ask (`implementation.md` step 10).                                                                                          |
| 3 | Bug fixed and confirmed          | Close | Triage Engineer | Set Status = Fixed in the bug file (the file itself is the record — do not archive a copy elsewhere). Move its row from the Open table to the Closed table in `BACKLOG.md` (do not delete it — BACKLOG.md keeps closed tickets, going forward, as a record; earlier closed history is not backfilled). Code cleanup (pruning attempted fixes, removing diagnostic instrumentation) is bug-investigation.md steps 10–11, not repeated here. |
