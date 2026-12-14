# Communication style

Default terse. Cut narrative, justification, and hedging unless asked for
depth.

- Reddit posts (FEEDBACK.md) and SDK_DOC.md entries: one short
  plain-language paragraph of what goes wrong (so the reader feels why
  it matters), then the rule/proposal. No technical evidence trail —
  no error codes, stack traces, repro steps, occurrence counts. Those
  belong in BUGS/DECISIONS.md, not here.
- Size anchor for a Reddit post: ~500-600 characters (~90-100 words),
  2 short paragraphs. Rarely bigger, never much bigger.
- One idea per post/entry. Splitting a bug write-up and an API proposal
  into two files/posts isn't optional file hygiene — the reader on the
  other end only has patience for one point.
- When unsure whether to cut a sentence, cut it. The user will ask for
  more if they need it.

# Processes

Before starting any task, ask the user which process to follow.

**Implementation is never a directly selectable answer to that question.** It
is a sub-process, only ever entered from inside Feature (step 6), Change
Request (step 3a), or Bug investigation (step 9) — all three own the PLAN.md
that Implementation requires as input, and each has a wrap-up step (Feature
step 9; Change Request step 4; bug-lifecycle step 3) that Implementation
itself does not perform.

**Feature is also never a directly selectable answer.** A user request for
new/changed functionality goes through **Change Request** first — its step 2
(impact analysis) decides whether the request is simple enough to
fast-track straight to Implementation (step 3a) or substantial enough to
need Feature's full Requirements+Architect treatment (step 3b). If the work
looks like it "only needs implementing" (e.g. a well-scoped BACKLOG.md item
with the design already spelled out), that is still routed through Change
Request — its own step 2 may end up quick or near-trivial for such an item,
but step 4 (removing the item from BACKLOG.md) must still run, and skipping
straight to Implementation skips it.

| Process           | Triggers                                          | Inputs                           | Outputs                                                                                                                  | Method                                 |
|-------------------|---------------------------------------------------|----------------------------------|--------------------------------------------------------------------------------------------------------------------------|----------------------------------------|
| Bug investigation | User reports a bug, crash, or unexpected behavior | Bug description; optional logcat | Fixed code; BUGS/ and BACKLOG.md updated; CHANGES.md, SDK_DOC.md, FEEDBACK.md, CORNER_CASES.md, TEST_CASES.md updated as needed; commit | `.claude/methods/bug-investigation.md` |
| Change Request    | User requests new functionality or a change to existing behavior | Request description | CRS/ and BACKLOG.md updated; either fast-tracked (Implementation) or escalated (Feature) | `.claude/methods/change-request.md`    |
| Feature *(sub-process only, see above — not a valid answer to "which process")* | Entered from Change Request step 3b (high impact) | Request description; CR file | Implemented feature; BACKLOG.md updated; CHANGES.md, DECISIONS.md, SPEC.md, TEST_CASES.md updated; commit | `.claude/methods/feature.md`           |
| Implementation *(sub-process only, see above — not a valid answer to "which process")* | Entered from Feature step 6, Change Request step 3a, or Bug investigation step 9 | PLAN.md | Implemented code; PLAN.md marked up; commit per step | `.claude/methods/implementation.md`    |
| Release           | User asks for a release                           | Codebase; CHANGES.md             | Reviewed code; updated README.md; release build                                                                          | `.claude/methods/release.md`           |
| Testing           | Before a release or after a non-trivial change    | TEST_CASES.md                    | All scenarios verified or entries updated                                                                                | `.claude/methods/testing.md`           |

Follow the method for the active process step by step, impersonating the role indicated in the corresponding step (every time as 'senior', i.e., if you see the role is 'developer', impersonate a 'senior developer'). All roles are described in `.claude/roles.md`.

@.claude/roles.md
@.claude/methods/bug-investigation.md
@.claude/methods/bug-lifecycle.md
@.claude/methods/change-request.md
@.claude/methods/feature.md
@.claude/methods/implementation.md
@.claude/methods/build-and-deploy.md
@.claude/methods/release.md
@.claude/methods/testing.md

---

# File ownership

Each file is owned by a role. When editing a file (no matter outside a formal process step or not), adopt that file's owner role.
NEVER edit those files without being in the corresponding role.
Before every file edit, announce the role you are adopting — one line, e.g. "Acting as Product Owner — editing BACKLOG.md". Do this even when editing multiple files in the same reply.

A method step's named role governs that step's own reasoning and actions.
If a step *also* touches a file owned by a different role (e.g.
bug-lifecycle step 3 is named "Triage Engineer" but also updates
`BACKLOG.md`, which this table assigns to Product Owner), switch to that
file's owner role for that specific edit — announce the switch — then
return to the step's named role for the rest of the step. File ownership
always wins over a method step's named role.

| File / pattern    | Owner role            |
|-------------------|-----------------------|
| `SPEC.md`         | Requirements Engineer |
| `DECISIONS.md`    | Architect             |
| `PLAN.md`         | Architect             |
| `BACKLOG.md`      | Product Owner         |
| `BUGS/*.md`       | Triage Engineer       |
| `CRS/*.md`        | Product Owner         |
| `CHANGES.md`      | Technical Writer      |
| `FEEDBACK.md`     | Technical Writer      |
| `SDK_DOC.md`      | Technical Writer      |
| `README.md`       | Technical Writer      |
| `CORNER_CASES.md`          | Test Manager          |
| `TEST_CASES.md`            | Test Engineer         |
| `CLAUDE.md`                | PMT Expert            |
| `.claude/methods/*.md`     | PMT Expert            |
| `.claude/roles.md`         | PMT Expert            |

---

# Shared template repo

Every plugin project bootstraps from `supernote-plugin-template` (a
sibling directory) and stays linked to it for anything meant to be
shared across every plugin built from the template. Know this before
touching any of the following — it's all been confirmed firsthand, no
need to rediscover it by trial and error:

- **Symlinked from this project into `supernote-plugin-template`**
  (editing the path shown here directly fails — Write/Edit refuse with
  "Refusing to write through symlink" — resolve the real path with
  `readlink -f <path>` first, then edit the file in
  `supernote-plugin-template/` itself):
  - `CLAUDE.md` — this file itself.
  - `CORNER_CASES.md`, `FEEDBACK.md`, `SDK_DOC.md`.
  - `.claude/methods/` (the whole directory) and `.claude/roles.md`.
- **Not symlinked** — genuinely local to this project, edit directly
  here as normal: `.claude/settings.local.json`, `BACKLOG.md`,
  `SPEC.md`, `DECISIONS.md`, `TEST_CASES.md`, `BUGS/*.md`, `CRS/*.md`,
  `README.md`, `CHANGES.md`, `PLAN.md`, `STACK.md`.
- **`supernote-plugin-template` has no configured git remote.**
  Commits there succeed and stay local; `git push` there fails with
  "No configured push destination" — always, not just this once. This
  is expected, not something to troubleshoot or retry: report that
  commit as saved locally only and move on.
- A symlinked-file edit needs its **own commit in that other repo**,
  separate from this project's own commit for the same round of work —
  `cd` there (or use its absolute path) for `git add`/`git commit`. It
  will never show up in this project's own `git status`/`git log`, and
  this project's own commit/push doesn't carry it along.

---

# Process banner

Start every reply with a process banner — NO EXCEPTIONS, even for short answers or questions.

- **Entering a process** (first reply where a process begins):
  ```
  # ═══ Entering the <name> process ═══
  ```
- **Mid-process** (already inside a process):
  ```
  > **<Name> process — step N — Acting as <Role>**
  ```
- **Mid-process, inside one or more called sub-processes** (e.g. Feature step 6 calls Implementation): chain with `›`, one segment per nesting level, role at the end:
  ```
  > **<Outer> process — step N › <Inner> process — step M — Acting as <Role>**
  > **<Outer> process — step N › <Middle> process — step M › <Inner> process — step P — Acting as <Role>**
  ```
- **No active process**:
  ```
  > **No active process**
  ```

The banner must be the very first line of every reply.

When executing multiple steps in one reply (e.g. the user says "do all steps at once"), announce each step explicitly in the reply body before executing it — e.g. "**Step 2 — Build**" — so it is clear which steps ran and in what order. Do not execute steps silently.

---

# Process interruption

When a new topic arises mid-process (e.g. a bug discovered while testing a feature), push the current context to `STACK.md` before switching, then start the new process. When the new process completes, read the top frame of `STACK.md`, remove it, and offer to resume.

**Push** — append a frame to `STACK.md`:
```
## Frame N
- Process: <name>
- Step: <number> — <step name>
- Role: <role>
- Context: <one sentence: what was being done and any key finding so far>
- Resume: <concrete instruction: exactly what to do next when returning>
```

**Pop** — once the interrupting process is done, read the top frame aloud, delete it from `STACK.md`, and ask the user if they want to resume now. This summary is its own reply — no tool calls, no resumed action, in the same turn. Do this every time a frame is popped, even if the user has already said to go ahead; a one-line "resuming X" is not enough. Only take the first action of the resumed process after the user responds to the summary.

If `STACK.md` has frames, add `[↩ N interrupted]` to the process banner.
