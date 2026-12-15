# PLAN — B-097: redefine with no new preview deletes the stale image

1. [x] test/fakes/snPluginLib.ts: add `FileUtils.deleteFile` (removes from
   `world.files`) and a `failNextPreviews` knob (generateLassoPreview
   reports failure, writes nothing). Export FileUtils.
2. [x] test/actions/preview-capture.test.ts: (a) redefine whose capture
   fails → `preview_<id>.png` gone, then Repair terms captures the term's
   current ink; (b) redefine whose capture works → file kept. Fails first.
3. [x] src/logic/renameAction.ts: after step 12, if no preview was
   captured, `FileUtils.deleteFile(<pluginDir>/preview_<id>.png)`, log
   the result. (B-096 reshapes step 12; whoever merges second rebases.)
4. [x] npm test + tsc green.

Redundancy check: no existing delete helper for preview files; the file
name is built in capturePreviewPng / findPreviewPaths / resultLists —
reuse one name builder if cheap, else keep the same literal.
