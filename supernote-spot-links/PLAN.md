# PLAN — CR-003 spots on any content

Design: `/mnt/project-files/spot-links/cr-003/design-review.md` (approved,
spike results at the end). Tag in place with `modifyElements`; never
delete or re-insert user content.

Spot content = every lassoed element except ⊙ marks, LINK elements (they
carry our `SL_L:` tag, and follow their strokes) and our padding dots
(`SL_P:`). Those three are neither tagged nor counted.

1. [x] **Fake SDK** (`test/fakes/snPluginLib.ts`): `modifyElements`
   models the spike — a stroke is rewritten under a new number at page
   scale with its points as given (so an un-rescaled foreign stroke
   moves), links covering it get the new number; text/geo keep theirs.
2. [x] **Tests first** (failing): `classify.test.ts` (REQ-080 any
   content → Create; REQ-090 Link only for handwriting, links allowed;
   no REQ-130 refusal); `anchor.test.ts` (text box + shape + strokes as
   one spot, nothing moves incl. foreign-scale strokes; a link over
   spotted ink survives with its destination, REQ-230; redefine shrink
   clears the left-out text box's tag, REQ-310; ⊙ right of the whole
   group, REQ-210); structure check `test/structure/tag-in-place.test.ts`:
   `modifyElements` on user content only in `tagContent`, no
   `deleteElements`/`insertElements` of user content in `anchorActions.ts`.
3. [x] **`elementSerializer.ts`**: `contentScreenRect(els, pageSize,
   padEmr)` — strokes as today, TEXT `textBox.textRect`, GEO
   `geometry.points` (px), padding converted to px. `toPageScale(el,
   pageSize)` — rescale a stroke's points + maxX/maxY (as `buildStroke`).
4. [x] **`anchors.ts`**: `Instance.strokes` → `content` (any type);
   `anchorIdOf`: `SL_A:` on any non-LINK element, `SL_M:` on TEXT;
   `isContent(el)`; `isUnchanged` compares content only; nearest-⊙
   assignment via `contentScreenRect`.
5. [x] **`anchorOperations.ts`** + **`refusals.ts`**: classify per
   REQ-080/090; drop `anchorInkOnly`, `cantLink`; messages say
   "content", not "ink".
6. [x] **`anchorActions.ts`**: `writeAnchor` = resolve after the save
   (existing `currentOf`, shapes extended to geo) → REQ-220 check on
   `contentScreenRect` → `tagContent` (rescale strokes, one batched
   modify: chosen ← `SL_A:id`, left-out ← `''`; reload; read back by
   shape; retry ×3; on failure restore the old tags, refuse) → delete old
   ⊙, save, insert new ⊙ recording the numbers re-read after tagging.
   `healMark` via `contentScreenRect`. Delete `insertCopies.ts`.
7. [x] **`highlightManager.ts`**, **`index.ts`**, **`linkActions.ts`**:
   `inst.content`; spotlight over `contentScreenRect`; `startLink` keeps
   only a defensive non-handwriting guard (`MSG.failed`).
8. [x] `npx tsc`, `npm test` green.
