# Supernote plugins

Monorepo for Vincent's Supernote (`sn-plugin-lib`) plugins.

| Folder | Plugin | Public releases |
|---|---|---|
| `supernote-symbol-definition/` | TermDefinition | [supernote-symbol-definition](https://github.com/vincentaravantinos/supernote-symbol-definition/releases) |
| `supernote-collapse-expand/` | CollapseExpand | [supernote-collapse-expand](https://github.com/vincentaravantinos/supernote-collapse-expand/releases) |
| `scribble/` | Scribble | [scribble](https://github.com/vincentaravantinos/scribble/releases) |
| `supernote-plugin-template/` | Scaffold for new plugins | none |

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
