# PLAN — CR-073 post-release tech debt

Behavior-preserving. `npm test` + `tsc` green after each step.

1. [x] Reapply 40f92bb (revert 52ddcba).
2. [x] AndroidManifest.xml: drop `android.permission.INTERNET`.
3. [x] highlightManager.ts: `showHighlightAndAwaitDismiss` shows through
       `spotlightRects` (one close-after-dismiss path, B-063 guard kept).
4. [x] refRectCache.ts: one `hitIn(map, page, x, y)`; the three exported
       hit-tests become one-liners on it.
5. [x] elementSerializer.ts: `serializedScreenRect(strokes, pageSize, pad)`
       (bbox → screen) and `strokesScreenRect(els, pageSize, pad)`
       (serialize first). Used by refRectCache ×3, orphanWarning,
       resultLists, highlightManager, captureLassoPreview, defineAction,
       renameAction. Each keeps its own padding.
6. [x] termPreview.ts: export `isTermInk(symbolId)`; recoverOrphanAction
       uses it.
7. [x] index.ts: one wrapper for Terms / Find orphans / Repair (busy,
       watchdog, permission, file path, busy view, cleanup, result
       message). Each keeps its watchdog and Terms its hand-over.
