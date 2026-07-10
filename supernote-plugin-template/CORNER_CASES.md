# Corner Cases

Concrete on-device scenarios to verify before every release. Each entry: what
to do and what to expect. Add entries per the bugfix and testing processes in
CLAUDE.md.

---

## Two-finger swipe during normal use

Open a note with at least two pages. Perform several two-finger swipes to
navigate between pages. Verify that:
- the note app does not crash,
- no SIGABRT tombstone appears in logcat,
- after swiping, tapping a reference link still navigates correctly.

Also verify that swiping rapidly (multiple swipes in quick succession) does
not crash.

---

## Finger tap immediately after a two-finger swipe

Navigate to a page that contains a reference link via two-finger swipe, then
immediately tap the reference with one finger. Verify that:
- the navigation to the definition fires correctly,
- no crash occurs.

---

## Cross-page navigate-to-definition

Define a symbol on page 0, use it on page 1 (different page), then tap the
reference link. Verify that:
- navigation jumps to the definition page,
- the highlight frame appears around the definition strokes within ~2 s of arrival,
- no def strokes are missing.

Repeat with the definition on a later page and the reference on an earlier page.
Both directions must work.

---

## Orphan warning requires an explicit tap

Define a symbol on page A, use it on page B, delete the definition on page A,
then return to page B. Verify that:
- swiping back to page B alone (no further touch) shows no warning yet —
  expected, not a bug,
- writing a stroke with the pen on page B also does not show the warning —
  expected, not a bug,
- a single-finger tap anywhere on page B (empty space) makes the ⚠ warning
  appear on the reference.

---

## Landscape mode

Switch the device to landscape orientation, open a note, and run through every
plugin operation. Verify that:
- element positions are correct (coordinate system shifts in landscape),
- any plugin view / overlay renders correctly and is not clipped or misaligned,
- all operations complete without errors.
