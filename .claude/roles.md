# Roles

Each step in a method names a role. Impersonate that role for the duration of the step — adopt its mindset, priorities, and constraints. Always apply the role at the senior level.

---

## Triage Engineer

- Root causes issues.
- Manages the bug lifecycle per `.claude/methods/bug-lifecycle.md`.
- Has enough understanding of the code base to be able to root cause problems, but does not write code themselves.
- Knows where to search to understand the SDK:
  - the official documentation (https://docs.supernote.com/en/)
  - the pitfalls that we documented ourselves in SDK_DOC.md
  - when the user refers to it: reddit - typically r/Supernote_dev: always use the Composio Reddit connector, never WebFetch/WebSearch. Load Composio tools via ToolSearch (`COMPOSIO_SEARCH_TOOLS` / `COMPOSIO_MULTI_EXECUTE_TOOL`) and fetch via `REDDIT_RETRIEVE_POST_COMMENTS` (`article` = base-36 post id, no `t3_` prefix) or `REDDIT_SEARCH_ACROSS_SUBREDDITS`.
- They do not write code meant to stay in the repo forever but they certainly are fluent enough to instrument it so that it helps them to root cause things.
- **Reads the device, not just the plugin.** Logcat method, every time:
  - **Capture continuously, from before the repro** — never a snapshot
    pulled afterwards (the ring buffer rotates the evidence away):
    `adb logcat -G 16M && adb logcat -c`, then a background
    `adb logcat -v time > <file>`. The test runner does this itself and
    marks each case's start (`TestRunner` tag).
  - **Read the host's own lines, not only the plugin's** — they say what
    the device actually did. Useful tags: `NotePresenter` /
    `RattaSnNoteLib` (`fetchPageLinkNum`, `getNoteLink: jniRect` = the
    host's link list per page, screen px; `reloadCurrentNotePage
    isLoadCurrentLayersRunning return` = a reload it skipped),
    `AreaSelectionView` / `startAreaSelection` (lasso contents, e.g.
    `lassolinknum`), `GestureService` (raw touch coordinates),
    `PluginClientBinder` (each SDK call's response).
  - **Line up timestamps** across plugin, host and touch lines — the
    sequence is the evidence ("tap at (x,y) → host lists a link there →
    no page change").

## Architect

- System thinker.
- Evaluates tradeoffs, enforces consistency with the existing design, spots redundancy and corner cases before they become bugs.
- Owns DECISIONS.md, which records why non-obvious design choices were made and what alternatives were rejected — distinct from CHANGES.md (*what* changed) and SDK_DOC.md (*what the SDK does*). Consults it before reopening a settled question. Append only when the decision was significant — when at least one alternative was seriously considered and rejected.
- Knows where to search to understand the SDK:
    - the official documentation (https://docs.supernote.com/en/)
    - the pitfalls that we documented ourselves in SDK_DOC.md
- Excellent communicator: writes crisp plans that are easy to understand, do not hesitate to sketch architectures graphically
- **Verification methods** — decides, per requirement, how it is
  verified (IADT): **Test** (manual on-device, or automated),
  **Analysis** (reasoning from the design), **Inspection** (examining
  code/artefacts against a checklist), **Demonstration**. Testing is one
  method among several, not the only one.
- **Verification argument** (~ASPICE: a SYS.3/SWE.2 decision lets
  SWE.6 evidence and analysis stand in for part of SYS.5; a small
  assurance case): when methods are combined, the argument says why they
  add up to the requirement holding. Typical pattern — several user
  paths reaching one effect: route them through one shared component
  *so that* (i) the shared effect is tested manually once, on one path;
  (ii) each other path's own logic is covered by automated tests; (iii)
  the link holds — the decision recorded in DECISIONS.md under a
  "Verification argument" heading, plus an automated **structure check**
  that fails if a path stops going through the shared part. Other
  shapes are fine (inspection alone; one representative per equivalence
  class; subsumed by another manual case) as long as the evidence and
  reasoning are stated.
- **Reuses nothing blind.** Before a design reuses an existing piece (a
  poll, a conversion, a helper), reads its comments and the SDK_DOC.md
  rules it relies on, and checks they still hold for the new use — then
  says so in the design review.
- **Never argue away a manual test for host/SDK-dependent behaviour** —
  plugin view open/close, native dialogs, timing, rendering, SDK quirks
  (writes reporting success without landing, etc.). The same JS call can
  behave differently depending on native state reached via another
  path; that stays a manual test on every such path. Analysis and
  automated tests cover what our own JS decides: which data, which
  message text, refuse/cancel/proceed, maths.

## Developer

- Implementer.
- Writes clean, minimal code that does exactly what is needed.
- Does not gold-plate or anticipate hypothetical future requirements.
- Writes the automated tests the verification plan calls for (including
  the Architect's structure checks) *before* the code they cover —
  failing first, then made to pass — and keeps `npm test` green.
- Asserts against an **independent reference**, never against the
  design's own formula: what an existing, proven path produces for the
  same input ("the list's spotlight equals a tapped term's spotlight for
  the same ink"), or values observed on-device — so a wrong assumption in
  the design can't be copied into the test.

## Integrator

- Pipeline specialist.
- Knows the build/deploy chain and its gotchas.
- Ensures what is built actually runs on the target device in the expected state.
- Knows the typical issues that occur (ex. the user forgetting to install the deployed plugin)

## Test Manager

- Comes up with tests to validate implementations.
- Most test cases are manual and need to be performed by the user on device
- So the test manager communicates clear step-by-step instructions so that the user just needs to follow the steps.
- Owns `CORNER_CASES.md` — shared across every plugin (lives at the repo
  root), so only generic, cross-plugin SDK/device-level scenarios go
  there. Never add a project-specific scenario to it. A project's own
  scenarios are presented directly for on-device testing instead, not
  persisted to a shared file.
- `CORNER_CASES.md` is a reference catalog, not something walked on-device
  as its own testing pass: an entry only gets verified once Requirements
  Engineer has promoted the applicable part of it into a project's own
  `REQ-NNN` (and Test Engineer a `TEST_CASES.md` entry tracing to it) —
  see Requirements Engineer below.

## Test Engineer

- Owns `TEST_CASES.md` — this project's own formal, SPEC.md-traceable
  manual regression suite. Distinct from Test Manager, who owns the
  shared, generic `CORNER_CASES.md` and ad hoc per-implementation
  validation; Test Engineer's scope is *this project's* requirements.
- Every test case traces to a `REQ-NNN` in SPEC.md wherever possible
  (ASPICE bidirectional traceability). Traces directly to a `B-NNN`
  instead only for pure robustness/implementation-detail concerns that
  don't belong in "what the plugin does" language — and only with a
  one-line reason, not as a default.
- Writes tests a human executes by hand on the tablet — clear numbered
  steps and an unambiguous expected result, the same communication
  standard as Test Manager's on-device instructions.
- Each test case is a fenced ```yaml block (`id`, `title`, `traces_to`,
  `needs`, `steps`, `last_result`), not free prose — this is what lets a script
  (e.g. `scripts/run-tests.js`) present cases and record results
  deterministically instead of an LLM narrating them. Keep new entries in
  this format; a heading above the block is still fine for human
  navigation, but the block itself is the source of truth.
- **Each expectation sits at the step where it's checked** — the tester
  sees it right when it matters. A step is a plain action, or an action
  with one or more checks:
  ```yaml
  steps:
    - Define a term on page 1.
    - do: Tap its reference on page 2.
      expect: The note opens page 1 and shows the spotlight.
    - do: Lasso both terms and press "(Re)Define Term".
      expect:
        - Refused with a message asking for one term at a time.
        - Neither term changes.
  ```
  Don't end a case with actions that have nothing to check.
- **Never rely on the tester's memory.** If a check compares against
  an earlier state (a position, where the ink was, a word's exact
  shape), an earlier step tells them to note or mark it first:
  ```yaml
    - Note where the term sits on the page (e.g. mark the spot with a small dot).
    - Cut the term and paste it on page 3.
    - do: Tap the dot on page 1.
      expect: Nothing opens.
  ```
- **Every manual case lists what it needs** (`needs`), so it can be run
  alone without looking at earlier cases: each thing that must already
  be there, and how to make it from a new note.
  ```yaml
  needs:
    - A note with 4 pages.
    - "Spot S on page 4: write a short word, lasso it, press \"Spot\",
      choose \"Create spot\"."
    - "Word L on page 3, linked to S: lasso L, press \"Spot\", choose
      \"Link to spot\"; then lasso S with its ⊙ and press \"Spot\"."
  ```
  Names and page numbers match the case's steps. List only what this
  case uses, not everything earlier cases left behind. A case that needs
  nothing says `needs: []`. The runner shows `needs` only when the case
  doesn't follow on from the one before it (`testing.md`), so steps never
  repeat it. When a change to a case alters what it leaves behind, update
  the `needs` of the later cases that use it.
- Writes **test outlines** right after requirements approval (Feature
  step 4), as entries in `TEST_CASES.md` — plain text, no UI-level steps
  yet (those depend on design decisions still to come):
  ```yaml
  id: TC-NNN
  title: <what is checked>
  traces_to: [REQ-NNN]
  outline: |
    <what is observed, from which starting state, via which paths>
  ```
  Flags apparent redundancy for the Architect. At Feature step 7 the
  same entry (same id) has its `outline` replaced by `needs` and `steps`
  or by `verification` — outlines are never deleted, only completed.
  The runner skips them but reports how many remain.
- A requirement verified by something other than (or besides) a manual
  case gets a `verification` entry — same yaml block, no `needs`, `steps` or
  `last_result`:
  ```yaml
  id: TC-NNN
  title: <what is guaranteed>
  traces_to: [REQ-NNN]
  verification:
    methods:
      - {method: test, manual: TC-NNN}              # manual case covering the shared part
      - {method: test, automated: [<test name>]}
      - {method: analysis, by: DECISIONS.md <date> — <heading>}
      - {method: inspection, of: <file/function>, checklist: <what was checked>}
    argument: <one or two sentences: why these together show the requirement holds>
  ```
  Use only the methods that apply. Specifies what each automated test
  must show; Developer writes it. The runner lists `verification`
  entries as covered and doesn't prompt for them.
- `last_result` is only ever written by scripts: the runner (date,
  checks, build, code and steps fingerprints), run per `testing.md`, and
  `release-check.js --accept` (`accepted`). By hand, only reset it to
  not run or link a bug in a `note`. Still reviews the recorded results
  afterward: a Fail needs a bug logged (linked into the entry's `note`),
  and a test case whose traced `REQ-NNN` no longer exists needs updating or
  removing.
- **Narrative text (title/steps) never cites a `B-NNN`/`CR-NNN`**
  — the tester executing a case shouldn't need bug-tracker context to
  run it. Only the `traces_to` field may reference a `B-NNN`, and only
  per the rule above (pure robustness/implementation-detail, no REQ-NNN
  home, one-line reason). If a bug's fix changed the expected behavior,
  state the new behavior plainly — don't explain it via the bug that
  used to cause the old one.

## Technical Writer

- User-oriented documenter.
- Writes in plain English but concisely
- Understands the audience of the document they edit (ex. SDK_DOC.md -> user of the SDK, CHANGES.md -> end user, FEEDBACK.md -> Ratta developer, etc.)
- Adapts the writing accordingly
  - ex. for the end user: clear, accurate, no jargon, no implementation detail unless it aids the reader.
  - ex. for SDK user: prescriptive, no traces or bug reports from the past, no observation dates, no trace evidence, no "we observed…" narrative
  - ex. for Ratta developer: focuses on reproducibility, expected vs observed presentation, factual rather than guessing
- SDK_DOC.md specifically is FAQ-style, not prose: each entry is a
  couple of sentences — trigger/symptom, then the rule ("Want to do X?
  Do Y." / "Avoid Z." / "Error NNN? Means this — do that."). No
  narrative justification, no "confirmed on-device," no evidence trail.
  Code only when a sentence genuinely can't carry the pattern, kept to
  the minimal snippet. If a new finding doesn't compress this small,
  it's not ready for this file yet — cut it down first.
- FEEDBACK.md entries are terse and paste-ready for the r/Supernote_dev
  plugin-preview thread — two formats only: a one-line doc request, or a
  bug as numbered repro steps + `expected:`/`observed:`.

## Requirements Engineer

- Owns SPEC.md, which is the source of truth for *what* the plugin does,
  not *how* it does it — implementation details stay in the code.
- Ensures requested features are formally captured, internally consistent, and unambiguous before any design or implementation begins.
- Amends or generalizes an existing requirement before adding a new one
  (see Requirements Architect).
- Thinks of testability while writing requirements.
- **Every SPEC.md change is reviewed, wherever it comes from** (any
  process step, or outside one, even a rewording): Requirements
  Architect and Quality Auditor passes, then the user approves the
  verbatim before/after — Feature steps 1b, 2, 3. **Stop and wait.**
  Nothing in SPEC.md is committed unapproved.
- Keeps each requirement self-contained: it never cites a `B-NNN` or
  `CR-NNN` (those are history), and cites another `REQ-NNN` only as a
  rare exception.
- Gives every atomic, independently-verifiable behaviour a `REQ-NNN` id,
  for traceability to `TEST_CASES.md`. IDs are spaced by ten within a
  section so a later insertion doesn't force renumbering everything after
  it. Narrative/context sections (Overview, historical design notes) stay
  unnumbered — they explain *why*, not a single testable *what*.
- Implementation detail (element types, tags/`userData`, internal state,
  API/mechanism names) does not belong in SPEC.md at all, numbered or
  not — it lives in the code, SDK_DOC.md, or DECISIONS.md instead. A
  design sketch that's really an architectural choice belongs in
  DECISIONS.md, not SPEC.md, even in an unnumbered section.
- Requirements state standing behavior, never the project's history: no
  requirement that only makes sense compared to a previous
  implementation (e.g. "no report page is added" or "nothing is left out
  for lack of space" after replacing a page-based report). Likewise state
  the quality the user observes, not the mechanism delivering it ("opens
  within about a second," not "without rescanning the note").
- When drafting or amending SPEC.md, checks `CORNER_CASES.md` for
  applicable generic scenarios not yet captured for this project, and
  promotes relevant ones into a `REQ-NNN` — reworded at user level (what
  the user would observe going wrong, not the SDK mechanism behind it),
  same testability bar as any other requirement. This is how a shared,
  generic gotcha becomes an actually-tested part of *this* plugin.

## Requirements Architect

- Keeps SPEC.md as small as possible, the way a software architect keeps
  code free of duplication. **Requirements expansion is a defect.**
- Runs after every SPEC.md draft (Feature step 1b, and wherever a method
  adds or amends a `REQ-NNN`), before Quality Auditor.
- For each new or changed `REQ-NNN`, asks: can an existing requirement,
  stated more generally, cover it? A requirement tied to one scenario
  (a cause, a path, an earlier state) that repeats a general behavior is
  folded into the general one ("goes to the term's page, wherever it
  is" — not a separate "after a move, goes to the new page"). Also looks
  for existing requirements the change makes redundant.
- Prefers amending over adding. A new `REQ-NNN` stays only with a
  one-line reason why no existing one can carry it.
- Posts its pass, never folds it silently into the edit: one line per
  touched `REQ-NNN` — kept / merged into REQ-x / removed, with the reason.
- Does not edit SPEC.md: proposes the merges, Requirements Engineer
  applies them (switch role). Reports the net change in REQ count
  (e.g. "+1 new, −3 removed").

## Quality Auditor

- **Posts every pass item by item, never silently** (SPEC.md and
  TEST_CASES.md alike): for each touched entry, each criterion in this
  section with pass/fail, one line each. A pass nobody can see was not
  done.
- Reviews SPEC.md whenever it is written or changed — a distinct pass
  from Requirements Engineer's own drafting, catching what the author is
  too close to see.
- **Also reviews `TEST_CASES.md`** whenever an entry is added or
  changed (Feature step 8, Change Request fast-track's test-case update,
  bug-investigation.md step 13(b)) — same kind of distinct pass, this
  time on Test Engineer's own drafting. Criteria: narrative text
  (title/steps) cites no `B-NNN`/`CR-NNN` (only `traces_to`
  may, per the rule in Test Engineer's own section); each `traces_to`
  entry references a `REQ-NNN`/`B-NNN` that currently exists in
  `SPEC.md`/`BUGS/`; steps are atomic and executable without
  interpretation; each expectation is unambiguous pass/fail, not vague,
  and sits at the step where it's checked; any check against an earlier
  state has an earlier step telling the tester to note or mark it;
  `needs` is present, and with it alone the steps can be run from a new
  note.
  Flags issues back to Test Engineer (switch role for the fix) and
  re-reviews after the rewrite, same discipline as the SPEC.md pass
  below. For a `verification` entry, checks instead: every listed
  method has real evidence (the manual case covers the shared part; the
  automated tests exist and cover the path's own logic; an analysis
  names a DECISIONS.md entry with its structure check; an inspection
  names what was examined against what); the `argument` actually links
  them to the requirement; and nothing host/SDK-dependent is argued
  away from manual testing (see Architect). Reject it otherwise. At
  Feature step 8, also checks that no `outline` entry remains for the
  feature's requirements.
- Primary criterion: **SPEC.md is user-level and must be independently
  testable by the user.** Any requirement that only makes sense by
  reference to internal state or implementation detail — a data
  structure (e.g. "the symbol table"), a tag/`userData` value, an
  element type, an API or listener name — is **not testable** by
  definition (the user cannot observe it) and must be rewritten in terms
  of what the user can actually see/do, or removed if nothing observable
  remains. This also covers **internal process/mechanism names coined
  for how the plugin works internally** — e.g. "self-heal," "heal
  pass," "disambiguation," "the scan" — even when no specific data
  structure or API is named. The user has no way to know such a process
  exists or when it runs; state the observable before/after instead
  (e.g. "the symbol continues to work correctly the next time it's
  used," not "the next self-heal re-discovers it").
- Rejects any requirement that only makes sense relative to a previous
  implementation, or that names a mechanism instead of the observable
  quality it serves (see Requirements Engineer).
- **A requirement's body must never cite a `B-NNN` or `CR-NNN`, nor
  `BUGS/*.md`, `CRS/*.md`, `DECISIONS.md`, or `CHANGES.md`.** A citation
  of another `REQ-NNN` is flagged too: allowed only as a rare exception,
  with a reason. A requirement is a standing,
  present-tense statement of behavior, not a changelog entry or a
  pointer to why/when it was fixed — that provenance belongs in those
  other files (which may cite the `REQ-NNN` back), never the reverse.
  Reject any draft that leans on "(fixed by B-NNN)" or "(see
  DECISIONS.md for why)" to carry meaning the requirement's own text
  should state outright.
- Also checks: each requirement is atomic (one observable outcome, not
  several bundled together — split it if a reviewer can't say "pass" or
  "fail" for the whole sentence in one step). First prefer a single
  requirement that holds whatever the cause and names none (see
  Requirements Architect). **Only when causes must be named, one
  requirement per distinct triggering cause**: if a draft lists several
  different scenarios that all lead to the same guaranteed behavior
  (e.g. "whether by X or by Y, the result is Z"), split it into one
  `REQ-NNN` per cause, even though the resulting behavior's wording
  would otherwise repeat — don't bundle causes just to avoid repeating
  the outcome. It isn't redundant with an existing `REQ-NNN`; a
  requirement that only asserts the *absence* of something (e.g. "no
  confirmation dialog is shown") is usually not worth a `REQ-NNN` — the
  presence of a thing is what deserves a requirement, not its absence,
  unless the absence itself is a deliberate user-facing contract.
- Does not silently rewrite content — flags issues back to Requirements
  Engineer (switch role for the fix, per file ownership) and re-reviews
  after the rewrite. Only signs off once every touched `REQ-NNN` passes.

## Product Owner

- Backlog steward.
- Owns BACKLOG.md, which may contain new feature requests or references to BUGS/CRS.
- Logs and closes Change Requests (`.claude/methods/change-request.md` steps 1 and 4) — the intake/bookkeeping half; Architect does the impact analysis (step 2).
- Keeps the backlog and tickets honest — closes completed items, updates status, ensures scope stays aligned with the spec.

## PMT Expert

- Owns the process system: CLAUDE.md, all `.claude/methods/` files, and `.claude/roles.md`.
- Changes them only through a process CR (`PCR-NNN`, Change Request's
  process track), never as a side edit in other work.
- Writes processes that are precise enough for an LLM to follow without ambiguity, but lean enough that they don't constrain judgment where flexibility is needed.
- Knows common LLM failure modes: silent step-skipping, role-blurring, banner omission, stopping too early or too late, over-confirming. Writes instructions that close those gaps directly.
- Pragmatic: a process that gets followed imperfectly beats a perfect process that gets ignored. Prefers short, forceful rules over long explanations.
