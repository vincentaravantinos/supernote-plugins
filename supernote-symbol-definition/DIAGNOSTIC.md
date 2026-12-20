# B-105 DIAGNOSTIC — Define can delete the wrong ink

## 1. Root Cause
Define, redefine and assign definition delete the user's lassoed strokes
by the numbers the lasso gave **before** their own `setLassoBoxState(2)` +
`saveCurrentNote()`. When that save commits the lasso as moved, the host
gives the lassoed strokes new numbers, and the tagged copies then reuse
the freed ones: the delete removes the copies, not the originals.

## 2. Chain of effects (define; host behaviour as in spot-links B-007's log)
1. User lassoes ink A (#4, #5) and presses Define.
2. Plugin keeps the lasso numbers {4, 5}.
3. Lasso dismissed + save: host logs `shifted true`, moves A by ~1 px and
   rewrites it as #20, #21. #4, #5 are free.
4. Copies inserted: tagged A → #4, #5; ≝ and underline after them.
   `insertCopies` sees all copies land.
5. Delete {4, 5} removes the tagged copies. Plain A (#20, #21) stays.

Redefine: same at step 5 for the new ink (`newRawNums`); the old term
ink is not in the lasso, so it is deleted correctly. Assign definition:
same for the definition strokes.

## 3. Observed issue
The term shows its ≝ and underline but no (or partial) tagged ink; the
user's handwriting stays as plain ink beside it. Taps and references for
that term then don't work; after a redefine the term loses its old ink
too. Handwriting itself is not lost (the lassoed ink is never the one
deleted).

## 4. Expected behavior
Lassoed ink replaced by its tagged copy, nothing else changed.

## 5. Fix Proposal
Must:
- After the save, read the page and map each lassoed stroke to its
  current element (untagged, same point count, positions within a few
  px). Delete only those numbers.
- If any lassoed stroke can't be mapped: refuse with "ink kept", write
  nothing (before the insert).
- Same in all three actions, through one shared helper (structure check
  that none deletes by lasso numbers).
- Port from spot-links B-007's helper if it has landed (code is copied,
  not shared); otherwise write it here and offer the port back.
Must not:
- Change the write order (save, insert, verify, delete).
- Re-insert on a short read.
Tests: fake-SDK rule "save commits a shifted lasso: renumbers lassoed
elements; inserts reuse freed numbers"; define / redefine / assign under
it (fail first). Assign's "kept old content" check compares lasso numbers
with a pre-save read: move it after the save too.

## 6. Replay under fix
1–3. Same; A is #20, #21 after the save.
3'. Post-save read maps lassoed A → #20, #21.
4. Copies → #4, #5.
5. Delete {20, 21}: plain A goes, tagged copy stays. Term complete.

## Risk assessment
- **Fix weight:** medium-light. One helper + three call sites, all
  covered by the fake SDK. Regression risk: a mapping that fails to match
  refuses the action ("ink kept") — safe, but annoying if tolerances are
  too tight; on-device checks of TC-001/003/008/009/012 cover it.
- **Occurrence:** rare. The whole v1.0.2 suite passed with many defines;
  what makes the host commit a lasso as moved is not known (B-007: 1 px,
  no deliberate drag recorded).
- **Damage:** a broken term, no lost handwriting; the user can delete the
  term and define again.
- **Recommendation:** fix, not park: light fix, and the same helper is
  being built for spot-links B-007. Best done right after B-007 merges,
  porting its helper.
