# Scribble (scribble)

App-specific rules for this plugin. Shared processes, roles and file
ownership are in the root `CLAUDE.md`; this file only adds what is
particular to this app.

- Plugin name `Scribble`, plugin ID `com.supernote.plugin.scribble`, npm/Gradle name `scribble`.
- Work from this folder: `npm install`, `./buildPlugin.sh`, `npm test`
  all run here. Testing needs the real device over adb; there is no
  emulator.
- Per-app tracking files (BACKLOG.md, SPEC.md, DECISIONS.md, BUGS/,
  CRS/, CHANGES.md, README.md, TEST_CASES.md) are the ones in this folder.
- Commit messages start with `scribble:`. Release tags are
  `scribble-vX.Y.Z` in this repo; the public GitHub Release with the
  `.snplg` asset goes to `vincentaravantinos/scribble`, which is where README.md's download
  links point.
