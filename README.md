# Supernote plugins

Monorepo for Vincent's Supernote (`sn-plugin-lib`) plugins.

| Folder | Plugin | What it does |
|---|---|---|
| [`supernote-symbol-definition/`](supernote-symbol-definition/) | TermDefinition | Define terms in your handwriting and reference them anywhere in the note |
| [`supernote-collapse-expand/`](supernote-collapse-expand/) | CollapseExpand | Collapse and expand handwritten notes |
| [`scribble/`](scribble/) | Scribble | Erase strokes by scribbling over them |
| `supernote-plugin-template/` | Scaffold for new plugins | |

Downloads and install steps are in each plugin's own README. Releases
are tagged per plugin, e.g. `scribble-v1.2.0`. Releases up to December
2026 stay on the plugins' original repositories.

Each app folder is a standalone React Native project. Build one with:

```
cd <app-folder>
npm install
./buildPlugin.sh   # bundles JS, packages the .snplg, pushes it via adb
```

Shared development processes live in `CLAUDE.md` and `.claude/`; shared
SDK knowledge in `SDK_DOC.md`, `CORNER_CASES.md` and `FEEDBACK.md`.

History: each folder was imported with its full git history from its
original repository (`git log -- <folder>` shows it). Original tags are
kept with the folder name as prefix, e.g. `scribble-v1.2.0`. The branch
`archive/supernote-collapse-expand-early-history` keeps collapse-expand's
pre-July 2026 history, which its `main` never contained.
