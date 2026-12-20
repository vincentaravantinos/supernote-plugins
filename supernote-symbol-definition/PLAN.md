# PLAN — B-105 resolve lassoed ink after the save

1. [x] Fake SDK (`test/fakes/snPluginLib.ts`): `world.shiftLassoOnNextSave` —
   the next `saveCurrentNote` moves the lassoed elements 1 px and gives
   them new numbers; the next inserts reuse the freed numbers first.
2. [x] Tests first (`test/actions/ink-safety.test.ts`): define, redefine
   (new ink, and old ink kept in the lasso), assign definition under the
   rule — term complete, no plain duplicate. Lassoed stroke gone after the
   save → refused, nothing written. Structure check: no delete by the
   lasso's own numbers in the three actions.
3. [x] `src/logic/lassoAfterSave.ts`: `resolveLassoAfterSave(filePath, page,
   lassoed)` — reads the page, maps each lassoed element one-to-one to a
   current element with the same userData and shape (same point count,
   one common offset of a few px). Returns `{nums, page}` or null.
4. [x] `defineAction`: call it right after the save; null → INK_KEPT_FAILURE
   before any write; delete the mapped numbers; pass the read to
   `insertCopies` as `before`.
5. [x] `renameAction`: same for the lassoed strokes; read the old term's
   elements after the save; delete the union.
6. [x] `assignDefinitionAction`: same; read old content after the save,
   kept = mapped numbers; delete mapped numbers.
