# PLAN — B-102: delete originals only once their copies are on the page

## Step 1 — Fake SDK: failNextCreates  [x]
`test/fakes/snPluginLib.ts`: `failNextCreates` fault (createElement fails),
so a test can make one stroke's copy fail to build.

## Step 2 — Tests first (failing)  [x]
`test/actions/ink-safety.test.ts`, each asserting the user's ink is still on
the page (independent reference: the stroke's own points, as written):
- define / redefine / assign with `dropNextWrites = 1` → ink kept, failure
  message; define leaves no tagged copy behind.
- define / redefine / assign with one copy failing to build → refused,
  note unchanged.
- define / assign with one unreadable stroke (no stroke data) → refused,
  note unchanged.
- redefine: one reference page's insert dropped → that reference keeps its
  old ink.
`test/structure/ink-safety.test.ts`: every `deleteElements` in
defineAction / assignDefinitionAction / renameAction follows an
`insertCopies` check in the same function (pins the shared path).

## Step 3 — Shared helper  [x]
`src/logic/insertCopies.ts`: `insertCopies(filePath, page, els, groups,
before?)` — reads the page (unless `before` is given), inserts, re-reads with
`getElementsUntil` until each group's tagged count ≥ before + its copies.
Returns which groups landed (all-or-nothing per group). No re-insert, no
reloadFile, saves untouched (callers already save before).

## Step 4 — defineAction  [x]
Refuse if any stroke can't be read or copied. Insert via insertCopies (one
group: def/defm of the fresh id; before = none, the id is new). On failure,
delete whatever of the fresh id landed (unique id → safe), return message.

## Step 5 — assignDefinitionAction  [x]
Same refusals. insertCopies with one group (defcontent of the term). On
failure: no untag, no delete, return message.

## Step 6 — renameAction  [x]
Def page: refuse if any new stroke can't be read or copied; insertCopies
(group def/defm of the term). On failure: delete nothing, stop before refs.
`updateRefsOnPage`: a reference with a stroke that fails to build is skipped
whole; insertCopies with one group per reference (ref/refpad of its refId,
before = the page read already done); delete and link only the references
whose copies landed.
