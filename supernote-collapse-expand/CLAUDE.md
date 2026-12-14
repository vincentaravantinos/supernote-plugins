# CollapseExpand (collapse-expand)

App-specific rules for this plugin. Shared processes, roles and file
ownership are in the root `CLAUDE.md`; this file only adds what is
particular to this app.

- Plugin name `CollapseExpand`, plugin ID `com.supernote.plugin.collapseexpand`, npm/Gradle name `collapse_expand`.
- Work from this folder: `npm install`, `./buildPlugin.sh`, `npm test`
  all run here. Testing needs the real device over adb; there is no
  emulator.
- Per-app tracking files (BACKLOG.md, SPEC.md, DECISIONS.md, BUGS/,
  CRS/, CHANGES.md, README.md, STACK.md) are the ones in this folder.
- Commit messages start with `collapse-expand:`. Release tags are
  `supernote-collapse-expand-vX.Y.Z`; the GitHub Release with the `.snplg` asset is
  published on this repo, and README.md's download link points at that tag.
