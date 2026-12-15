# PLAN — B-096: a redefine never moves the term's ink

1. [x] Tests first (`test/actions/preview-capture.test.ts`, failing):
   - extend on the right (old ink kept, new ink on its right) → the
     term's strokes lie exactly where the user wrote them (reference:
     the written points) and the preview holds every stroke;
   - the reference keeps its left edge (reference: the old reference's
     left edge as stored before the redefine);
   - a redefine started off the term's own page is refused, nothing
     changes (replaces "redefine from another page").
   Structure check (`test/structure/shared-paths.test.ts`):
   `captureLassoPreview` is called only from `termPreview.ts`.
2. [x] `src/logic/renameAction.ts`: refuse when `currentPage !== defPage`;
   drop step 5's term alignment (build strokes with zero delta), the
   step-6 capture and the cross-page delete branch; step 12 always runs;
   update the header comment.
3. [x] `updateRefsOnPage` (same file): anchor each rebuilt reference on
   the old reference's top-left (EMR min x, max y) instead of top-right;
   `shiftIntoPage` unchanged.
