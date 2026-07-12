# Corner Cases

Concrete on-device scenarios to verify before every release. Each entry: what
to do and what to expect. Add entries per the bugfix and testing processes in
CLAUDE.md.

---

## Two-finger swipe during normal use

Open a note with at least two pages. Perform several two-finger swipes to
navigate between pages. Verify that:
- the note app does not crash,
- no SIGABRT tombstone appears in logcat.

Also verify that swiping rapidly (multiple swipes in quick succession) does
not crash.

---

## Landscape mode

Switch the device to landscape orientation, open a note, and run through every
plugin operation. Verify that:
- element positions are correct (coordinate system shifts in landscape),
- any plugin view / overlay renders correctly and is not clipped or misaligned,
- all operations complete without errors.
