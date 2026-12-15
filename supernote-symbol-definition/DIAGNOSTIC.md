# DIAGNOSTIC — B-096

## 1. Root Cause

A redefine moves the rebuilt term ink so that its top-right corner lands
on the old ink's top-right corner (`renameAction` step 5, aligned on
minimum EMR x/y; EMR y runs right to left on screen). The move is a
leftover of the old two-step "rename" flow and has no purpose today.
When it actually moves the ink, the host's outline of a rebuilt stroke
also covers the handwritten stroke it replaced, and the preview lasso,
built from points only, then misses that stroke.

## 2. Chain of effects

1. The user adds ink on the **right** of the term and redefines.
2. The combined ink's right edge is further right than the old one, so
   step 5 shifts the whole term left (21.9 px in the log).
3. Step 9 inserts the shifted copy while the handwritten strokes are
   still on the page; step 10 deletes them afterwards.
4. The host's outline of the rebuilt copy of the rightmost stroke also
   covers the handwritten original's spot (extra piece x 553.5–575.2,
   identical to the original's outline) and keeps it after the delete.
5. Step 12 lassoes the term from its stroke points plus an ≈18 px margin
   (rect right edge 570). The extra piece reaches 575.2, so the host
   leaves that stroke out of the selection.
6. The exact-selection guard (B-090) sees `[4,5,6,7]` instead of
   `[4,5,6,7,8]` and saves no preview.
7. Side effect of step 2: every reference is also lined up by its right
   edge, so the references grow to the left by the same amount.

## 3. Observed issue

After the second extending redefine, "Terms" shows "Term x page y"
instead of the term's preview. The term (and its references) also
jump about 22 px left, unnoticed.

## 4. Expected behavior

After a redefine, the term's ink stays exactly where the user wrote it,
the ≝ and underline are placed around it, and "Terms" shows a preview
of all of its ink.

## 5. Fix Proposal

Must:
- **Never move the term's own ink on a redefine** (drop step 5's
  alignment for the term; rebuilt strokes go where they were written).
  Covers ink added on either side, "keep only selected strokes", and
  erase-first (already unshifted today).
- Changed case, accepted: old ink left in place, replacement written
  elsewhere on the page, only ≝ + new ink lassoed → the old ink is
  deleted and the new ink stays where written (today it jumps onto the
  old ink's spot); ≝ and underline move to it.
- **Remove the "redefine from another page" path** (step 6 capture,
  the cross-page delete branch, header comment, its test). A redefine
  started from a page other than the term's own (only reachable by
  pasting a lone ≝ or definition elsewhere) is refused with a message.
- **References: anchor each rebuilt reference on the old reference's
  top-left corner** instead of top-right, so a longer term grows to the
  right as text does (still kept on the page, REQ-049).
- Add a requirement for where the term's ink ends up after a redefine
  (SPEC.md has none), with a test case.
- Automated tests first: extend on the right → term ink unmoved and
  preview of every stroke; reference keeps its left edge.

Must not:
- Loosen the B-090 exact-selection guard or widen the preview margin
  (the margin must stay below the ≝/underline gaps).
- Change insert-before-delete ordering (crash safety).
- Touch Repair terms' preview restore (separate issue).

## 6. Replay under fix

1. The user adds ink on the right of the term and redefines.
2. **No shift**: the rebuilt strokes are built exactly where the
   handwritten ones are. — chain broken here.
3. The copy is inserted over the handwritten strokes, then those are
   deleted (unchanged).
4. Any extra outline piece covers the stroke's own spot, as in the
   first (passing) redefine today.
5. The preview lasso contains every term stroke.
6. The selection matches; the preview is saved.
7. References keep their left edge and grow to the right.
