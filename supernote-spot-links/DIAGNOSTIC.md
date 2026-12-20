# B-007 DIAGNOSTIC — Shrinking a spot deletes nearby ink

## 1. Root Cause
`writeAnchor` deletes by element numbers read **before** its own
`saveCurrentNote()`. That save can commit the lasso as a move: the host
rewrites the lassoed elements under new numbers, and the plugin's copies
then reuse the freed numbers. The delete hits the copies instead of the
originals.

## 2. Chain of effects (TC-006 step 5, run log 21:41:39–44)
1. Spot = S #4, E #11 #12 #13, ⊙ #1. User lassoes S + ⊙.
2. Plugin reads the lasso and the spot from the page (S #4, ⊙ #1).
3. `setLassoBoxState(2)` + save: host logs `shifted true`, rewrites the
   lassoed S → #16 and ⊙ → #17 (1 px left).
4. Copies inserted: new S → #1, new E → #4 #6 #7 (freed numbers reused).
5. Delete list from step 2: {4, 11, 12, 13, 1} → removes new S (#1), one
   new E stroke (#4), old E #11–13. Old S #16 and old ⊙ #17 stay.
6. New spot strokes looked up as "own tag, not on the page before" → none
   (#16 was there before). ⊙ inserted anyway with no strokes.

## 3. Observed issue
One E stroke gone, the old ⊙ kept, a second ⊙ added; S is the old ink,
the new spot has no strokes.

## 4. Expected behavior
⊙ right of S only; E stays as plain ink; nothing else lost.

## 5. Fix Proposal
Must:
- Read the page **after** the save and resolve everything from that read:
  map each lassoed element to its current element (same tag, same
  number of points, positions within a few px), then re-find the spot
  instance (strokes + ⊙) in that read. Serialize ink from it.
- If any lassoed element or the spot's ⊙ can't be mapped: refuse with
  "ink kept", write nothing.
- Before deleting, check every number in the delete list is in the
  post-save read and is the element it should be; else delete nothing
  and take back the copies (existing path).
- Take the new strokes' numbers from the post-insert read (before the
  delete); write the ⊙ only if all of them are found.
Must not:
- Change the write order (copies first, verified, then delete).
- Re-insert on a short read.
Tests: fake SDK rule "save commits a shifted lasso: renumbers the
lassoed elements; inserts reuse freed numbers", and shrink/grow/create
cases under it (fail first).

## 6. Replay under fix
1–3. Same; host moves S → #16, ⊙ → #17.
2'. Plugin reads the page after the save: lassoed S maps to #16, spot =
   S #16, E #11–13, ⊙ #17.
4. Copies inserted: new S #1, new E #4 #6 #7.
5. Delete {16, 11, 12, 13, 17}: only originals go.
6. New S = #1 (from the post-insert read). ⊙ written with [1]. E = plain
   #4 #6 #7. Matches step 4.

## Risk
Medium-light: one function plus a mapping helper, covered by the fake
SDK. Same pattern in symbol-definition `defineAction` (deletes by lasso
numbers after the same save): separate issue.
