# PLAN — B-099

1. [x] `src/logic/resultLists.ts` — `gatherOrphans`: for each page, pass that page's listed orphan refs (`OrphanRefLocation[]`, with symbolId) to `checkOrphanedRefs`.
2. [x] `src/logic/orphanWarning.ts` — `checkOrphanedRefs` takes those refs; `select` = instance matches one by `reflinkNumInPage`, or by `symbolId:refId` when the ref has no link number. Delete `hasDefOnDisk`, the table lookup, and the now-unused `getOrCreateTable`/`TAG_DEF` imports.

Redundancy check: reuses `markOrphansOnPage` and the same matching rule as `markOrphanInstance`; no new helper.
