# Corner Cases

Concrete on-device scenarios to verify before every release. Each entry: what
to do and what to expect. Add entries per the bugfix and testing processes in
CLAUDE.md.

**Scope — shared across every plugin.** This file is symlinked into each
plugin project from the template; it is a running memory of things that
commonly go wrong on the Supernote plugin system in general (SDK quirks,
device-level gotchas), not a per-project test checklist. Entries must stay
generic enough to make sense for *any* plugin — no project-specific
concepts (a plugin's own domain objects, features, or bug IDs). A
project's own scenarios belong somewhere local to that project instead
(e.g. presented directly for on-device testing, not persisted here).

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

---

## Computed element geometry must survive `insertElements`

For any plugin that computes an element's position/rect from arithmetic on
other coordinates (e.g. a midpoint, an average, a scaled offset) rather than
copying a value straight from the SDK: exercise it with inputs on both sides
of parity (e.g. bounding boxes whose combined dimensions are once even, once
odd). Verify that:
- `insertElements` succeeds in both cases,
- a fractional result isn't silently truncated or rejected — the host
  validates rect fields as strict integers and fails the *entire* batch
  atomically if one is fractional, not just the offending element.
