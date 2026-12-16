# B-101 — Diagnostic

## 1. Root Cause

`ensurePageLoaded` (`src/logic/refRectCache.ts`) reads the note's term
record with `getOrCreateTable`, which turns "no record for this note"
into "a record with zero terms". So in a note the plugin has no record
for yet (renamed or copied), every reference looks orphaned.

## 2. Chain of effects

1. The note is renamed or copied. Its term record is keyed by the old
   path, so the new path has none.
2. The user taps a reference before pressing any plugin button.
3. `ensurePageLoaded` reads the record → empty table.
4. No reference gets a tap area; every reference link goes to the
   orphan tap areas instead.
5. The tap hits an orphan area → `markOrphanInstance` adds a ⚠.
6. The plugin shows "This term no longer exists."
7. Pressing Terms later recovers the record (REQ-100); the ⚠ stays.

## 3. Observed issue

A live term is reported gone, and its reference gets a ⚠ that has to be
erased by hand.

## 4. Expected behavior

A tap never reports a term gone, or adds a ⚠, on the basis of a record
that doesn't exist. Once the record exists (after any plugin button),
the tap works as usual.

## 5. Fix Proposal

Minimal (agreed with the user): in `ensurePageLoaded`, read the record
with `readTable`. If there is none, build no tap areas and leave the
page unloaded, so the next tap reads it again (same pattern as a failed
read, B-080). Must not: run the recovery scan or show its alert from a
tap; change anything for notes that have a record. Accepted side
effect: until a plugin button is pressed in such a note, tapping a
reference (or a term's own ink) does nothing. Existing ⚠ marks are not
removed. README's "Copied or renamed notes" section is updated.

## 6. Replay under fix

1. Same.
2. Same.
3. `readTable` → no record → no tap areas, page stays unloaded.
4. — (chain broken: no orphan areas)
5. The tap hits nothing: no ⚠.
6. No message.
7. Pressing Terms recovers the record; the next tap reads the page again
   and jumps to the term as usual.
