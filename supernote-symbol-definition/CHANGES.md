# Changes

## Unreleased

### Fixed
- Defining, redefining or assigning a definition right after dragging the
  lasso now uses the ink where you dropped it. Before, the term could end
  up with its ≝ and underline but none of its ink. If the plugin can't
  find the dragged ink, it tells you to lasso it again and changes
  nothing.
- Defining, redefining or assigning a definition no longer risks losing
  your handwriting: the original ink is removed only once its copy is
  safely on the page. If that can't be confirmed, your ink is kept and a
  message tells you so.
- In a copied or renamed note, tapping a reference before pressing any
  plugin button no longer says the term is gone or adds a ⚠. The tap does
  nothing until you press Terms once, which finds the note's terms again.
- **Find orphans** no longer puts a ⚠ next to a reference whose term still
  exists (for example while you redefine a term by erasing its ink but
  keeping its ≝).
- **Find orphans** shows a deleted term's ink preview even when only a rough
  one was saved, instead of "Deleted term". Repair terms also finds such a
  rough preview again when a term has lost track of it.

### Changed
- The plugin no longer asks for internet access. It never used it.
- Internal cleanup: no change in how the plugin behaves.

## v1.0.2

### New
- **One lasso button, "Term Operations"**, replaces "(Re)Define Term",
  "Assign Definition" and "Find Usages". It does what fits your selection:
  plain handwriting is defined right away; with a term in the selection,
  you pick from the options that apply (redefine, assign or detach its
  definition, find usages).
- **One toolbar button, "Terms"**, replaces "Insert Reference", "Find
  Orphans" and "Repair Terms". It opens the term picker as before; **Find
  orphans** and **Repair terms** are buttons below the list.
- **Find orphans** and **Find usages** show their results in a pop-up
  list instead of adding a report page to your note. Tap an entry to go to
  that reference and spotlight it. Reopening a list is instant;
  **Refresh** rescans the note. Report pages created by earlier versions
  stay in your note — delete them by hand if you no longer need them.
- **Repair terms** also gives references that lost their link a working
  link again, brings back references that slipped off the page, and
  restores missing previews in the Terms list.
- To shrink a term, select the strokes to keep (with or without erasing
  the others by hand first) and choose "Redefine (keep only selected
  strokes)".

### Changed
- Tapping a reference whose term you moved to another page takes you
  straight to the term, instead of asking you to tap again. Every other
  reference to that term is updated at the same time. The term's old page
  may show briefly first.
- **Detach definition** is now its own option and no longer asks for
  confirmation. The definition's ink stays on the page as ordinary
  writing.
- A term whose ink ends too close to the right edge of the page is no
  longer defined or redefined, because its ≝ wouldn't fit. A message asks
  you to move the ink further left.
- When the plugin recovers the terms of a copied note, the Terms list
  shows their previews right away. If one can't be found (e.g. the note
  came from another tablet), a message tells you to press Repair terms.

### Fixed
- References could lose their underline and tap-to-jump after being
  inserted or copy-pasted, after redefining their term, or after
  recovering an orphaned term.
- References crept a little on every redefine and could end up past the
  page edge, where they couldn't be seen or tapped.
- Redefining a term could make a reference on the term's own page
  disappear.
- Redefining a term by adding ink on its right moved the whole term.
- After a redefine, a term's preview in the Terms list could show the ≝,
  miss strokes, or go missing. When a clean picture isn't possible, the
  list now shows a rough one.
- Tapping a reference sometimes didn't take you to its term until you
  reopened the note.
- Tapping a reference near its right end, or after inserting or deleting
  a page, could jump to the term without showing the spotlight.
- Right after defining a term, tapping it sometimes did nothing until you
  left the page and came back.
- The ⚠ orphan marker could appear away from its reference, and a second
  one could be added. Each orphaned reference now gets exactly one, right
  beside it. Markers already misplaced stay where they are — erase them
  by hand.
- Pressing a plugin button with a reference or a term lying under it
  could also trigger that reference or term.
- Tapping the plugin's pop-ups with the pen could leave a small dot on
  the page underneath.
- An operation could stay stuck on "Working…" forever.

## v1.0.1

- Works with Supernote's new plugin permission system (Chauvet
  3.29.44 / 2.26.41 and later). The plugin asks for permission to read
  and edit your note the first time it needs it. If you cancel, or go to
  Settings instead, the action is simply cancelled — try it again once
  you've granted access. Permissions you grant or remove in Settings take
  effect right away, without restarting the plugin.

## v1.0.0

First release. TermDefinition lets you mark handwriting — a word,
phrase, or math/code notation — as a term, reference it anywhere else in
the note, jump back to it with a tap, and keep every reference in sync
when the term changes. See README for the full feature walkthrough.

### Limitations
- Overall it can be pretty slow.
- Clearly we are pushing the limits of the plugin system here, there
  are many multi-page changes, many async modifications and interactions.
- Meaning it can often be a bit buggy. To fix misbehavior: try the
  **Repair Terms** button, or activate/deactivate the plugin (and worst
  case restart the device, but so far never was needed for me).
