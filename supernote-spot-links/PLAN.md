# PLAN — B-007 (DIAGNOSTIC.md Fix Proposal)

1. [x] Fake SDK (`test/fakes/snPluginLib.ts`): inserts reuse freed numbers
   (lowest free); `world.lassoMovesOnSave`: the next save rewrites the
   lassoed elements under new numbers, 1 px off (run log 21:41:39.96).
2. [x] Tests (`test/actions/anchor.test.ts`), failing first: shrink and
   grow with a lasso moved on save — only originals deleted, E stays
   plain, one ⊙ recording the new strokes; unmappable lasso → inkKept,
   note unchanged.
3. [x] `src/logic/anchorActions.ts` `writeAnchor`: after the save, map the
   selection onto the page read (`currentOf`: same type/tag, same point
   count, points or text box within a few px); re-find `old` in that read;
   serialize from it; new numbers from the post-insert read; delete only
   numbers in that read; ⊙ only if every new stroke is found.
   `redefineAnchor` passes the instance; writeAnchor re-finds it.
