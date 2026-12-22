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

**Process changes are Change Requests too.** Any request to change
`CLAUDE.md` or `.claude/` — however small, and even when it comes up in
the middle of other work — is a process CR, `PCR-NNN`, handled by
Change Request's process track (`.claude/methods/change-request.md`).
Never edit `CLAUDE.md` or `.claude/` outside a PCR. Asked mid-work: a
project thread follows "One issue, one thread"; a local session pushes to `STACK.md` and switches.

| Process           | Triggers                                          | Inputs                           | Outputs                                                                                                                  | Method                                 |
|-------------------|---------------------------------------------------|----------------------------------|--------------------------------------------------------------------------------------------------------------------------|----------------------------------------|
| Bug investigation | User reports a bug, crash, or unexpected behavior | Bug description; optional logcat | Fixed code; BUGS/ and BACKLOG.md updated; CHANGES.md, SDK_DOC.md, FEEDBACK.md, CORNER_CASES.md, TEST_CASES.md updated as needed; commit | `.claude/methods/bug-investigation.md` |
| Change Request    | User requests new functionality or a change to existing behavior, or a change to the process itself (`PCR-NNN`) | Request description | CRS/ and BACKLOG.md updated; either fast-tracked (Implementation) or escalated (Feature) | `.claude/methods/change-request.md`    |
| Feature *(sub-process only, see above — not a valid answer to "which process")* | Entered from Change Request step 3b (high impact) | Request description; CR file | Implemented feature; BACKLOG.md updated; CHANGES.md, DECISIONS.md, SPEC.md, TEST_CASES.md updated; commit | `.claude/methods/feature.md`           |
| Implementation *(sub-process only, see above — not a valid answer to "which process")* | Entered from Feature step 6, Change Request step 3a, or Bug investigation step 9 | PLAN.md | Implemented code; PLAN.md marked up; commit per step | `.claude/methods/implementation.md`    |
| Release           | User asks for a release                           | Codebase; CHANGES.md             | Robustness-reviewed code; full test run; updated README.md; published release                                            | `.claude/methods/release.md`           |
| Tech debt         | Early after a release is published                | Codebase on `main`               | Coherence and duplication findings; accepted ones logged as CRs                                                          | `.claude/methods/tech-debt.md`         |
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
@.claude/methods/tech-debt.md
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
| `scripts/known-gaps.yaml`  | Product Owner         |
| `CLAUDE.md`                | PMT Expert            |
| `.claude/methods/*.md`     | PMT Expert            |
| `.claude/roles.md`         | PMT Expert            |

PMT Expert edits its files only while working a `PCR-NNN` (see
"Processes").

---

# Monorepo layout

This repo holds every Supernote plugin plus the shared template. Claude
Code loads this root `CLAUDE.md` from any subfolder, and the app's own
`CLAUDE.md` on top of it.

```
CLAUDE.md, .claude/          shared processes, roles, methods (this file)
SDK_DOC.md, CORNER_CASES.md,
FEEDBACK.md                  shared, cross-plugin knowledge (root only)
BACKLOG.md, CRS/PCR-NNN.md   process change requests (root only)
scripts/, .github/           repo-level scripts and the pull request checks
supernote-plugin-template/   scaffold for new plugins (code + build tooling)
<app>/                       one self-contained React Native plugin per folder
  CLAUDE.md                  app-specific rules and facts
  SPEC.md, BACKLOG.md, DECISIONS.md, TEST_CASES.md, CHANGES.md,
  STACK.md, PLAN.md, BUGS/, CRS/, README.md   per-app tracking files
```

- **Work inside one app folder at a time.** Every per-app file named in
  the methods (`BACKLOG.md`, `SPEC.md`, `BUGS/B-NNN.md`, `PLAN.md`, …)
  means the copy in the active app's folder. If it isn't clear which app
  a task is about, ask before touching any file.
- **Shared files live only at the repo root**: `SDK_DOC.md`,
  `CORNER_CASES.md`, `FEEDBACK.md`, `CLAUDE.md`, `.claude/`, and the
  process CRs (`BACKLOG.md`, `CRS/PCR-NNN.md`). Never create per-app
  copies of them. An edit to them is part of the same commit as
  the app work that prompted it.
- **No symlinks.** Everything is committed in this one repo.
- **Builds are per folder.** Each app is a standalone React Native
  project: run `npm install` inside the app's folder, then build it with
  `scripts/build-branch.sh <app>` (see "Branches, builds and the
  tablet"). There is no root Gradle or npm project.
- **Commits** touch one app (plus any shared root files) and start with
  the app's short name, e.g. `symbol-definition: B-090 fix …`. A PCR's
  commits touch only root files and start with `process: PCR-NNN …`.
- **Tags and releases** are prefixed with the app folder name, e.g.
  `supernote-symbol-definition-v1.0.2`.
- **Shared code is copied, not linked.** `src/logic/busy.ts` and similar
  pieces started in the template and were copied into each app; a fix to
  one copy does not reach the others. When fixing such a piece, say which
  other apps carry a copy and offer to port the fix.

---

# Branches, builds and the tablet

Several threads work in parallel; the tablet holds one build per plugin
(same `pluginID` replaces it). So the user must always know which branch
is installed, and test results must never be hidden by a branch switch.

- **The main folder stays on `main`.** `~/Desktop/supernote-plugins` on
  the Mac is never switched to another branch. Full test runs
  (`testing.md`) happen only there, against a `main` build.
- **The user runs `try-branch`, not a Claude session.** To get a branch
  built, installed and tested, push it, then post one command in a
  fenced code block:
  ```
  cd ~/Desktop/supernote-plugins && scripts/try-branch.sh <app> <branch> TC-NNN
  ```
  It makes the worktree, runs `npm test`, builds, waits for the install,
  checks the installed version, runs the cases (several allowed; none =
  stop once installed) and pushes the results to the branch as a commit
  `<app>: on-device results on <version>`. Start a Remote Control
  session for this only when Claude has to look at the Mac or tablet
  itself: reading logs, a diagnosis, a script that stopped.
- **Read the results commit before merging.** The user's 👍 on the test
  request counts as passed only if that commit is on the branch, says
  `pass` for every case asked, and names the last commit that changed
  the app. Otherwise say what is missing.
- **One worktree per branch**, which `try-branch` creates. A Claude
  session on the Mac uses the same one; if it isn't there yet:
  `git worktree add ../supernote-plugins-wt/<short> <branch>` (`<short>`
  = branch name after `project-thread-`), then `npm install` in the app
  folder. Nothing else touches that worktree.
- **Every build is stamped.** Build with `scripts/build-branch.sh <app>`,
  never `./buildPlugin.sh` directly: it puts branch + commit in the
  version and the `.snplg` name (not committed). An install request
  names the file and the version to check under Settings → Apps →
  Plugins.
- **Branch checks stay on the branch.** Single-case checks run in the
  branch's worktree, so their results ride in its PR.
- **Clean up when its PR merges** (or the branch is dropped). If the
  branch was built on the Mac, the thread's closing reply gives the
  command, again in a fenced code block:
  ```
  cd ~/Desktop/supernote-plugins && scripts/try-branch.sh --clean <app> <branch>
  ```
  It deletes the branch's builds from the tablet, keeps its test logs in
  the main folder, removes the worktree and updates the main folder. It
  can wait, so the thread resolves without waiting for it. The installed
  plugin stays until the next install.
- **Never two copies side by side.** A second `pluginID` is a different
  plugin, not the build that ships.

## Pull request checks

GitHub runs `.github/workflows/checks.yml` on every PR: all apps' tests
and TypeScript checks (`npx tsc --noEmit`), the scripts' own tests, and
`scripts/check-records.js`, which compares SPEC.md, TEST_CASES.md, the
code, `BUGS/`, `CRS/` and BACKLOG.md.

- **Merge only once `checks` has passed on the PR's last commit.** Not
  run, still running or cancelled is not passed. Never merge around it.
- **Before pushing**, run `node scripts/check-records.js` yourself (it
  needs `npm ci` done in one app), and `npx tsc --noEmit` in each app you
  changed. A branch may be red while work is in progress.
- **Fix what it reports.** Never weaken a check or a test to get green.
- **`scripts/known-gaps.yaml`** lists the accepted gaps, which don't
  block. Fixed one: delete it there in the same PR, or the check fails.
  Adding one needs the user's OK first: name the gap and why it can wait.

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

When a new topic arises mid-process (e.g. a bug discovered while testing a feature) — and you are not a Claude project thread (those log it or hand it off instead, see "One issue, one thread") — push the current context to `STACK.md` before switching, then start the new process. When the new process completes, read the top frame of `STACK.md`, remove it, and offer to resume.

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

---

# Working from a Claude project thread

Applies when you run as a thread of a Claude project (cloud session or
Remote Control on the Mac). The thread setup pushes you to keep moving;
this file wins over that.

- **Guard first.** If this `CLAUDE.md` has no `# Processes` section, or
  `.claude/methods/` can't be read (e.g. a dangling symlink in an old
  per-app repo), say so and stop. Never work without the process. Work
  in the `supernote-plugins` monorepo, not the old per-app repos.
- **A "reply" is each message you post to the thread.** Each starts with
  the process banner. Role announcements ("Acting as X — editing Y") go
  in the posted message, since the user never sees tool calls.
- **Which process:** if the thread's brief names one, the first reply's
  banner enters it. Otherwise ask with a choice card (Bug investigation /
  Change Request / Release / Tech debt / Testing / none) before starting.
- **"Stop and wait" steps are hard stops** — post, then wait for the
  user, even though the thread could carry on.
- **👍 = yes.** The user's 👍 reaction on a reply answers yes to that
  reply's own ask — an approval, a go-ahead, or "done" — and nothing
  wider. A 👍 on a reply that asks nothing is just an acknowledgement.
  So a reply that waits for approval ends with what a 👍 approves, e.g.
  "👍 = approve the diagnostic" or "👍 = passed, and merge".
- **Never ask twice.** The user's last approval on an issue also
  covers commit, push and merge: a passed final on-device check, an
  approved PCR, or "park it". Its ask says so ("👍 = passed, and
  merge"). Then wrap up (cleanup, docs, close, commit, push, merge)
  without another ask. Ask again only at a later step that is itself a
  stop and wait (e.g. a SPEC.md change), and that ask covers the merge.
- **An open thread needs something from the user.** Whatever the thread
  is about (issue, brainstorm, release texts, test run): when nothing is
  left for the user or for you to do, resolve it. Don't keep it open
  "in case"; writing in it reopens it.
- **The last message says what is needed.** Whenever you stop with the
  thread open, your last message ends with one line:
  `**Needed from you:** <action>`.
  - It makes sense on its own, hours later: what to do or decide, on
    what (link, file, command, version), and how to answer (`👍 = …`).
    Never "see above", "waiting for your feedback" or "let me know".
  - It goes at the end of *every* such message. If you answer a side
    question while an ask is pending, repeat the ask in full.
  - Several asks: number them, all in that last message.
  - Nothing of yours lands below it: update the checklist *before*
    posting the ask. The app's own lines ("… went offline", "paused")
    can still appear below; don't repost the ask because of them.
  - A choice card counts as the line if it is the last thing posted.
  - Waiting on something else (another thread, a release): write
    `**Nothing needed from you:** waiting for <what>, then I <next step>`.
- A Remote Control session on the Mac follows this file too; the thread
  relaying its result still owns the banner.

## One issue, one thread

An issue is a `B-NNN` or `CR-NNN` in an app folder, or a `PCR-NNN`
(process change) at the repo root.

- **One thread per issue being worked on**, titled
  `<app> B-NNN: <symptom>` (e.g. `collapse-expand B-028: Fold arrow ignores tap`), or
  `process PCR-NNN: <change>` for a process change. Other threads
  (discussions, test runs, releases) are fine, but never carry an issue:
  they may log a bug (below), not analyse or fix it.
- **A small follow-up stays in the thread.** If a change or process
  request builds on what the thread just did and is small, do it there,
  reopening the thread if needed. It still gets its own number (from the
  coordinator), CR file and PR. It gets its own thread only if it is
  unrelated, concerns another app, or needs the full Feature process.
- **The coordinator assigns the number** before the thread starts or the
  bug is logged, after checking the highest `B-`/`CR-` number in the app
  folder (for a `PCR-`: in the root `CRS/`) on `main`, in open thread
  titles *and* among the numbers it already gave out (it notes each in
  project memory) — parallel threads on separate branches would
  otherwise both create the same `B-NNN`.
- **A bug found mid-work is logged first; it gets a thread only if it is
  fixed now.** This holds in every thread, test runs and releases
  included, and replaces the STACK.md push/switch of "Process
  interruption" (STACK.md stays for local single-session work):
  1. Ask the coordinator for a number (symptom + app).
  2. Log the bug (bug-lifecycle step 1) with what you already know. No
     further analysis. Commit it on its own branch from `main`, not on
     your issue's branch, and open a PR.
  3. Ask the user one question: **fix now or later?** Say in a sentence
     or two what goes wrong and when, and that either answer also merges
     the bug file. Several bugs at once: one message, one answer each.
     Carry on with your own work meanwhile.
  4. Merge the bug file, then:
     - **Later:** the bug stays Open in `BACKLOG.md`, not Parked. No
       thread; the coordinator starts one if the user takes it up.
     - **Now**, or the user can't tell without analysis: ask the
       coordinator for its thread, where analysis and discussion happen.
- **Exception: a bug caused by a fix that isn't merged yet** stays in
  that fix's thread. It still gets its own number and file, on the fix's
  branch; don't ask now or later, the fix can't merge without it.
- **Any other change request found mid-work**: don't switch. Ask the coordinator
  for a new thread (request + app), which opens the CR file (CR step 1)
  itself, then carry on with your own issue.
- **Any other process request mid-work is a new issue too**, even a
  one-line tweak the user calls "in parallel" or "while you're at it":
  ask the coordinator for a PCR thread, attaching the user's message, and
  tell the user in one line. Never edit `CLAUDE.md` or `.claude/` as part
  of another issue.
- **The thread resolves when the issue does**: Fixed/Done, or Parked
  (bug-lifecycle step 2 — parking is a decision). It also resolves when
  the user leaves the issue for later: the issue stays Open in
  `BACKLOG.md`, not Parked, with its file up to date and merged. Taking
  the issue up again reopens the same thread.
- **When it resolves, report back and stop.** The coordinator decides
  the next thread (e.g. a test run); don't start the next work yourself,
  except a small follow-up the user asks for.
- **A Fail in a test-run or release thread** is a bug found mid-work:
  log it and ask now or later, as above. In a release, "now" holds the
  release until the fix is merged and re-tested; "later" lets it go out
  with the bug known and Open.
