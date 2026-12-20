# PLAN — CR-002 (+ B-008): nothing to do on an unchanged spot

1. [x] `test/unit/classify.test.ts`: failing tests first — `classify(sel, linkStarted, unchanged)`:
   unchanged, no link → refusal `MSG.nothingToDo`; unchanged + link → `['linkThere']`;
   changed → as today. `test/actions/button.test.ts`: exact spot lasso → message, nothing
   written; ⊙-only lasso → same; pasted-copy Link there now runs directly (no pop-up).
2. [x] `src/logic/refusals.ts`: `nothingToDo: 'Nothing to do here.'` (REQ-140).
3. [x] `src/logic/anchorOperations.ts`: `classify` takes `unchanged`; drops Redefine when
   set; no op left → `MSG.nothingToDo` (REQ-100/110/140).
4. [x] `src/logic/anchors.ts`: `isUnchanged(inst, selection)` — selection minus the
   instance's ⊙ is empty or exactly `inst.strokes` (by numInPage; read before any save).
5. [x] `src/index.ts`: when the lasso holds one spot, read the page, find its instance,
   pass `isUnchanged` to `classify`. Read failure / no instance → `false` (Redefine as today).
