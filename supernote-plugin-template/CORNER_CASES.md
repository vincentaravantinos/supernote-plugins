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

## Page-numbered plugin state survives content relocation

For any plugin that stores a page number pointing at specific tagged
content (not just re-deriving it fresh each time): tag some content, let
the plugin record its page, then relocate it — insert or delete a page
before it, or cut-and-paste it to a different page — by any means, not
just the plugin's own operations. Verify that:
- the plugin's next self-heal/validation pass re-discovers the content at
  its new location instead of concluding it was deleted,
  - and be sure to include cut-and-paste, not just page insert/delete —
    a fix keyed only to page-count changes can miss the paste case.

---

## Landscape mode

Switch the device to landscape orientation, open a note, and run through every
plugin operation. Verify that:
- element positions are correct (coordinate system shifts in landscape),
- any plugin view / overlay renders correctly and is not clipped or misaligned,
- all operations complete without errors.
