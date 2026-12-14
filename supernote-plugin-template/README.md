# Supernote Plugin Template

A starting point for new Supernote (`sn-plugin-lib`) plugins: the React
Native/Android scaffold, build tooling, and the development workflow +
SDK knowledge accumulated across earlier plugins.

## Using this template for a new plugin

1. Copy this folder to a new top-level folder in this monorepo, e.g.
   `cp -R supernote-plugin-template my-plugin` (skip `node_modules/`).
2. Add a short `CLAUDE.md` in the new folder for app-specific rules (see
   the other app folders for the shape). Shared rules stay in the root
   `CLAUDE.md`.
3. Run `scripts/rename-project.sh <snake_case_name> <PascalCaseName>`, e.g.:
   ```
   scripts/rename-project.sh symbol_definition SymbolDefinition
   ```
4. Fill in `PluginConfig.json` (`desc`, `iconPath`, `versionName`), replace
   `assets/icon.png` with a real icon, and `npm install`.
5. Replace `SPEC.md` with the new plugin's actual specification — it's the
   source of truth `CLAUDE.md` requires.
6. Reset `BACKLOG.md` / `CHANGES.md` / `DECISIONS.md` / `FEEDBACK.md` to empty
   (they already are in the template) and start filling them in as work
   progresses.
7. Build with `./buildPlugin.sh` (bundles the RN JS, packages
   `PluginConfig.json` + assets into a `.snplg`, and pushes it to a connected
   device via adb).

## What's reusable here

- The development processes (`CLAUDE.md`, `.claude/`) and shared SDK
  knowledge (`SDK_DOC.md`, `CORNER_CASES.md`, `FEEDBACK.md`) live at the
  monorepo root and apply to every plugin.
- **Root `SDK_DOC.md`** — accumulated `sn-plugin-lib` knowledge that the official
  docs (https://docs.supernote.com/en) don't cover: cached-vs-real file
  semantics, lasso/trail-cache behaviour, element I/O cost, timers, rendering
  order, etc. Keep adding to it as new plugins discover more.
- **`src/logic/busy.ts`** — single-flight + self-healing busy guard for the
  main button handler (and any gesture-driven live updates sharing it).
- **`src/index.ts` / `App.tsx` / `index.js`** — button registration, lasso
  read, and the non-blocking "working…" overlay pattern
  (`showPluginView`/`closePluginView`).
- **`src/utils/diagnostics.ts`** — `summarizeElement(s)` for compact element
  logging during triage.
- **`buildPlugin.sh` / `.ps1`**, RN/Android boilerplate, lint/format configs.

## What you'll add per-project

- `SPEC.md` — the new plugin's behaviour spec.
- Whatever data model / serialization the plugin needs in `src/model` and
  `src/utils` (the collapse/expand-style `userData` tagging pattern is
  documented in `SDK_DOC.md` and worth reusing if the plugin needs persistent,
  page-anchored state).
- The actual action logic in `src/logic`, wired up from the `TODO` in
  `src/index.ts`.
