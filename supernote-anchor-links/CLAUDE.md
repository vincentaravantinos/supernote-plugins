# AnchorLinks (anchor-links)

App-specific rules for this plugin. Shared processes, roles and file
ownership are in the root `CLAUDE.md`; this file only adds what is
particular to this app.

- Plugin name `AnchorLinks`, plugin ID `com.supernote.plugin.anchorlinks`,
  npm/Gradle name `anchor_links` (proposed; set when the code is copied in).
- The code starts as a copy of `supernote-symbol-definition`, trimmed to
  this app's SPEC.md — copied at implementation time, not before. Code
  shared with that app (busy guard, spotlight, scans) is a copy: say so
  when fixing it there or here.
- Work from this folder: `npm install`, `npm test`; build with
  `scripts/build-branch.sh supernote-anchor-links` from the repo root. Testing
  needs the real device over adb; there is no emulator.
- Per-app tracking files (BACKLOG.md, SPEC.md, DECISIONS.md, BUGS/,
  CRS/, CHANGES.md, README.md, TEST_CASES.md) are the ones in this folder.
- Commit messages start with `anchor-links:`. Release tags are
  `supernote-anchor-links-vX.Y.Z`.
