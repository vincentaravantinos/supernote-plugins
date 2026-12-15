# B-097 diagnostic

Not confirmed on screen: the user chose to follow the code+log reading
without a tablet check.

## 1. Root Cause

A term's preview image is always saved as `preview_<id>.png`, and a
redefine that captures no new preview leaves the old file there. Repair
terms (and recovery) treat "the file opens" as "the file is current", so
they link the old image again.

## 2. Chain of effects

1. The term is defined; `preview_<id>.png` shows its first ink.
2. The user redefines it; the preview capture fails (B-096's trigger).
3. `renameAction` saves the term with no preview path; the old file stays.
4. The user presses Repair terms; `findPreviewPaths` finds the file loads.
5. It records the file as "restored" and does not put the term in the
   capture list.
6. The term is linked back to the old image; log: "restored 1, captured 0".

## 3. Observed issue

Repair terms reports a restored preview, and the Terms list (inferred)
shows the term's old ink instead of the ink it was redefined with.

## 4. Expected behavior

Repair terms captures a new preview from the term's current ink. A term
never shows a preview of ink it no longer has.

## 5. Fix Proposal

Must:
- In `renameAction`, once the new ink is written, if no new preview was
  captured, delete `preview_<id>.png` with the SDK's
  `FileUtils.deleteFile`. Repair terms then finds the image missing and
  captures it from the current ink, as it already does for any lost
  image.
- Log the delete result, and test it on-device (a SDK write that says it
  worked but didn't would bring the bug back).
- Automated test: a redefine with a failed capture deletes the file; one
  with a successful capture keeps it.

Must not:
- Change `findPreviewPaths`: recovery (CR-065) still needs "file there →
  link it back", which is right whenever the file is current.
- Delete before the redefine has written its new ink: if it fails
  earlier, the old ink and its preview are both still valid.
- Fix why the capture failed: that is B-096.

## 6. Replay under fix

1. Same.
2. Same.
3. `renameAction` saves no preview path **and deletes the old file**.
4. Repair terms: the file no longer loads, so the term goes on the
   capture list.
5. Repair terms visits the term's page and captures its current ink.
6. The Terms list shows the new ink; log: "restored 1, captured 1".
