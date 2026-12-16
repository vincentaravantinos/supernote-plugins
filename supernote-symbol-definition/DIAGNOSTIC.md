# B-100 — Diagnostic

## 1. Root Cause

Two places guess a term's image file name instead of reading a stored
path, and both guess only the clean name `preview_<id>.png`. Since
CR-068 a rough capture is saved as `preview_<id>_rough.png`, which
neither looks for.

## 2. Chain of effects

1. A term's preview is captured rough (redefine, recover or Repair terms
   where the lasso caught extra or missed strokes): only
   `preview_<id>_rough.png` exists.
2. The user deletes the term's definition; its references become orphans.
3. Find orphans: `gatherOrphans` has no table entry for the gone term,
   so it sets `previewPath = preview_<id>.png`.
4. That file doesn't exist; the image fails to load.
5. The list shows "Deleted term" text instead of the image.

Same blind spot, second path: a term that lost its stored path (table
rebuilt from tags) → `findPreviewPaths` tries only `preview_<id>.png` →
not found → the term stays without an image, though its rough one is on
the tablet.

## 3. Observed issue

Orphans list: "Deleted term" text for a term that has a rough image.
(Fake SDK only — not seen on device.)

## 4. Expected behavior

REQ-063: each orphan group starts with the term's ink preview — the
rough one if that is all there is.

## 5. Fix Proposal

- One helper in `previewPaths.ts`: given a term id, return the clean
  image if it loads, else the rough one if it loads, else none (uses the
  existing `imageLoads` check; names from `elementSerializer.ts`'s
  `previewName`, exported).
- `gatherOrphans` uses it instead of the hardcoded name.
- `findPreviewPaths` uses it when a term has no stored path. A rough
  image found that way is relinked **and** still counted as missing, so
  Repair terms retakes it (CR-068's existing rule for rough images).
- Must not: change capture, file naming, or behaviour when a clean image
  exists. No SPEC.md change.
- Tests: `test/actions/orphan-rough-preview.test.ts` (2 fail today, 1
  guards the clean case).

## 6. Replay under fix

1. Only `preview_<id>_rough.png` exists.
2. Term deleted; references orphaned.
3. `gatherOrphans` asks the helper → clean fails, rough loads →
   `previewPath = preview_<id>_rough.png`. **Chain broken here.**
4. Image loads.
5. The list shows the term's (rough) image.

Second path: `findPreviewPaths` → helper finds the rough image → term
relinked to it, listed as missing → Repair terms tries a clean capture,
keeps the rough one if that fails.
