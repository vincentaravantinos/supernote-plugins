# PLAN — B-098: refuse define/redefine too close to the right edge (REQ-014)

1. [x] `test/actions/right-edge.test.ts` (failing first): define and
   redefine with ink ending ~1332 px and ~1391 px → refused with the
   message, note unchanged; ink ending ~1314 px → accepted, preview is
   the term's own strokes (no ≝).
2. [x] `src/utils/elementSerializer.ts`: export `defMarkFitsRight(screenRect,
   pageSize)` — the unclamped ≝ position `buildDefMarkEl` uses, fits
   inside the page. `buildDefMarkEl` reuses the same position maths.
3. [x] `src/logic/refusals.ts`: `RIGHT_EDGE_REFUSAL` text (one wording).
4. [x] `defineAction` / `renameAction`: right after the strokes are
   serialized, before any capture or write, return the refusal if the
   ≝ doesn't fit.
5. [x] `npm test` green; `tsc`.
