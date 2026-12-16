# PLAN — B-100 (rough previews found by name)

1. [x] `src/utils/elementSerializer.ts`: export `previewName`.
2. [x] `src/logic/previewPaths.ts`: add `findPreviewFile(pluginDir, id)` —
   clean if it loads, else rough if it loads, else undefined (reuses
   `imageLoads`). `findPreviewPaths` uses it when a term has no stored
   path; a rough result is relinked and still listed as missing.
3. [x] `src/logic/resultLists.ts`: `gatherOrphans` uses `findPreviewFile`.
4. [x] Tests: `test/actions/orphan-rough-preview.test.ts` green; full `npm test` green.

Redundancy check: no other place builds a preview file name
(grep `preview_`); `imageLoads` and `previewName` are reused, not copied.
