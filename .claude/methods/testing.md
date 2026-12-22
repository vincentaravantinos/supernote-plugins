# Method: Testing

Corner cases are not walked separately here — an applicable one is already
a `REQ-NNN` in SPEC.md (Requirements Engineer promotes relevant
`CORNER_CASES.md` entries when drafting/amending requirements, see
`roles.md`) and therefore already has a `TEST_CASES.md` entry tracing to
it.

If the project has a `scripts/run-tests.js` (or equivalent `npm run
test:cases`), use it instead of narrating TEST_CASES.md's entries
conversationally — it presents each step and its expectations
verbatim (not paraphrased), asking for each result at its step, and writes `last_result` back deterministically,
which is a stronger reproducibility story than an LLM re-describing the
same entry differently each run.

A full run goes through the cases in order, each starting from the state
the previous one left, so the runner doesn't show their prerequisites
(`needs`). It shows them before the first step whenever a case is run out
of that sequence: always with `--case`; with `--pending` or a resumed
run, for each case whose predecessor in the suite order wasn't run just
before it.

With each result the runner stores the build the tablet ran, a
fingerprint of its code and one of the steps (CRS/PCR-017.md), which
`release-check.js` compares with the release. It reads the build from the
plugin's start-up line, or asks for the version if it didn't see one.

The runner also captures logcat for the whole run, marks each case's
start, and on a Fail saves a report (case, steps done, failed check,
note, logs) under `test-logs/`, then tells the tester how to discuss it:
write "some test failed" in the test-run thread of the Claude app. That
thread reads the newest fail reports in `test-logs/`, logs one bug per
fail from its report — no re-telling — and asks the user for each: fix
now or later (CLAUDE.md, "One issue, one thread"). Only a "now" gets a
bug thread. Claude stays out of the
test execution itself, so a run is deterministic and auditable.

| # | Step                  | Role          | Instructions                                                                                                                                                                                                                                                                                                                                                                                                    |
|---|-----------------------|---------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 0 | Run automated tests   | Developer     | Only in the main folder, on `main`, with a stamped `main` build installed (CLAUDE.md, "Branches, builds and the tablet") — check the installed version shows `main` and the current commit. Run `npm test` (if the project has one). All green before any manual testing — a red automated test is a bug investigation first; a structure-check failure also voids the `verification` entries whose argument relies on it until fixed. |
| 1 | Verify all test cases | Test Engineer | Run the test-case script (e.g. `npm run test:cases`; `--pending` to skip already-recorded cases, `--case TC-NNN` for a single one) so the user can execute each case on-device and record Pass/Fail as they go. Afterward, review the results: for each Fail, log a bug (`bug-lifecycle.md` step 1) and link it into that test case's recorded note. If a traced `REQ-NNN` no longer exists (requirement changed/removed): update or remove the test case and note why. |
