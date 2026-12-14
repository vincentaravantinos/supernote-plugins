# TermDefinition (symbol-definition)

App-specific rules for this plugin. Shared processes, roles and file
ownership are in the root `CLAUDE.md`; this file only adds what is
particular to this app.

- Plugin name `TermDefinition`, plugin ID `com.supernote.plugin.termdefinition`, npm/Gradle name `term_definition`.
- Work from this folder: `npm install`, `./buildPlugin.sh`, `npm test`
  all run here. Testing needs the real device over adb; there is no
  emulator.
- Per-app tracking files (BACKLOG.md, SPEC.md, DECISIONS.md, BUGS/,
  CRS/, CHANGES.md, README.md, TEST_CASES.md) are the ones in this folder.
- Commit messages start with `symbol-definition:`. Release tags are
  `supernote-symbol-definition-vX.Y.Z`; the GitHub Release with the `.snplg` asset is
  published on this repo, and README.md's download link points at that tag.
- `npm run test:cases` runs the scripted test cases (`scripts/run-tests.js`);
  test-run logcat and failure reports go to `test-logs/` (gitignored).
