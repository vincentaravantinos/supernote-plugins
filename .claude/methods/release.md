# Method: Release

Run each pass separately — do not fold them together. Stop and wait after each.

**Code changes first, tests second, words last.** Steps 1–2 may change
code; step 3 runs the full test suite on `main`; steps 4–7 change no
code. **`scripts/release-check.js` decides whether the tests still count**,
not Claude: it lists every manual case without a full pass on the
release's code and the case's current steps, whatever changed (comments
and the version number don't count as code). After any code change, run it
again. The user re-runs each listed case (`--case TC-NNN`) or accepts it
by name, with a reason, in their own terminal; never run `--accept` or
edit `last_result` for them, and don't present some cases as safe to
accept unless asked. Coherence and
duplication reviews are not part of a release: they come right after it
(`.claude/methods/tech-debt.md`).

| # | Step | Role | Instructions |
|---|------|------|--------------|
| 1 | Robustness review | Architect | Review operation sequences for data-loss risk when a call fails mid-execution. Order mutations so an interruption leaves the note in the least-damaged state. Merge any fix to `main`. **Stop and wait.** |
| 2 | Publish-review self-audit | Architect | Only if this release is heading to a public/store submission (not for a personal-use build) — walk through Supernote's own Plugin Review Process & Publishing Requirements as a checklist: diff every declared permission in `PluginConfig.json`'s `uses-permissions` against what the code actually gates behind it (both directions — nothing declared-but-unused, nothing used-but-undeclared); grep for every delete/overwrite/clear operation and confirm each is reachable only via explicit user action, never silently; inventory every network call site and whether any user-data transmission is disclosed; grep for hardcoded IPs/hostnames (even a harmless one reads like a C2 pattern to a reviewer seeing the code cold); reread the plugin's own `desc`/description against what it actually does at runtime; confirm `PluginConfig.json`'s `name` isn't a leftover npm/scaffold slug. Merge any fix to `main`. **Stop and wait.** |
| 3 | Full test run | Test Engineer | Follow `.claude/methods/testing.md` on `main` with steps 1–2's fixes merged. Each Fail is logged as a bug, and the user decides: fix now (the fix is merged before going on) or later (the release goes out with the bug Open in `BACKLOG.md`). Commit the results, then run `node scripts/release-check.js <app>` from the repo root and post its list. If it isn't empty, the ask is: re-run, or accept with ``cd ~/Desktop/supernote-plugins && node scripts/release-check.js --accept <app>`` (in a fenced code block). Commit the acceptances too. Go on only once it prints `READY`. **Stop and wait.** |
| 4 | Changelog review | Technical Writer | Go through CHANGES.md: consistent, readable, not redundant. **Stop and wait.** |
| 5 | Comment cleanup | Developer | Comments are read mostly by the LLM, which sees files in fragments. **Keep:** what the file can't show (SDK quirks, ordering constraints, cross-file couplings), rejected alternatives ("don't simplify to Y — B-NNN"), and ticket IDs (`B-NNN`/`CR-NNN`/`REQ-NNN`) as short grep-able pointers to the full story — prefer a short comment + ID over a long one. **Remove:** narration of the obvious, history ("used to…"), and claims that go stale (counts, "currently"). Fix any comment that's now wrong — a stale comment misleads more than a missing one. Comments only — no code change. **Stop and wait.** |
| 6 | User manual | Technical writer | Ensure README.md is up to date: what the plugin does, how to install, how to use — written for the end user. |
| 7 | Publish release | Integrator | Bump the version (CHANGES.md's `## Unreleased` heading → `## vX.Y.Z`; the plugin's own version metadata, e.g. `PluginConfig.json`'s `versionName`/`versionCode`). GitHub's "latest release" is shared by every app here, so point README's download link at the app's own tag (`releases/download/<app-folder>-vX.Y.Z/<file>.snplg`). Merge both to `main`, then in the Mac's main folder run `scripts/publish-release.sh <app>`: it re-runs `release-check.js` and `npm test`, builds the package from that commit, publishes the GitHub Release `<app-folder>-vX.Y.Z` with it attached, and checks the download link. **Never publish or replace a release's package any other way.** If it refuses, fix the cause or go back to step 3. (An app without a test runner has no recorded results to check: tell the user, who decides how to publish it.) Then tell the coordinator the release is out, so the app's tech-debt thread (`tech-debt.md`) comes next. |
