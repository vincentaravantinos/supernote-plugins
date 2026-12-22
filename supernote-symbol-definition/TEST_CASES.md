# Test Cases

The run order is the file order (also listed in `scripts/test-order.txt`).
The whole run uses one test note, set up in the first cases and reused
by every later case, so no case re-creates a term or reference an
earlier one already left on the page:
- Term A (a short word) on page 1, with references on pages 2-5, plus a
  device copy-paste of the page-2 reference (marked with a dot).
- Term B (one short symbol) on page 1, with references on pages 2 and 3.

Within each group, simple checks come before the cases that build on
them.

---

## Group 1: Core loop — the test note

### TC-001 — Define a term; the plugin's two buttons

```yaml
id: TC-001
title: Define a term; the plugin has one lasso button and one toolbar button
traces_to:
  - REQ-010
  - REQ-011
  - REQ-012
  - REQ-013
  - REQ-109
  - REQ-350
  - REQ-460
  - REQ-470
  - REQ-480
  - REQ-490
  - B-078 (no REQ — pen/host input robustness, not plugin behavior)
needs: []
steps:
  - Create a new note with 6 pages — the test note for the whole run. On page 1,
    write a short word (a few connected strokes) — this is term A.
  - do: Lasso it and look at the lasso toolbar.
    expect: The plugin shows exactly one button, "Term Operations".
  - do: Press "Term Operations".
    expect:
      - The ink has a ≝ marker at its right edge, vertically centered.
      - The ink is underlined.
  - do: Finger-tap the term's own ink.
    expect: The spotlight shows immediately, with no navigation and no delay.
  - do: Tap anywhere to dismiss the spotlight, then open the toolbar.
    expect: The plugin shows exactly one button, "Terms".
  - do: Press "Terms".
    expect:
      - The picker lists the term, with a preview matching what you wrote.
      - '"Find orphans", "Repair terms" and "Cancel" are below the list.'
  - do: Select the pen as the drawing tool and tap Cancel with the pen.
    expect: The picker closes and leaves no mark where the pen tapped.
last_result:
  date: 2026-12-20
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-064 — A term too close to the right edge is refused

```yaml
id: TC-064
title: Define and redefine refuse ink that leaves no room for the ≝ on the right
traces_to:
  - REQ-014
needs:
  - A note with 6 pages.
steps:
  - On page 6, write a short word whose last stroke touches the right edge of
    the page.
  - do: Lasso it and press "Term Operations".
    expect:
      - A message says the ink is too close to the right edge and asks to lasso
        it again and move it further left.
      - The ink is unchanged, with no ≝ and no underline.
  - Clear the lasso, lasso the word again and drag it about 0.5 cm to the left.
  - do: Press "Term Operations".
    expect: The word becomes a term, its ≝ to the right of the ink, not touching it.
  - Write a few strokes touching the right edge of the page.
  - do: Lasso them together with this term's ≝ and press "Term Operations",
      choosing "Redefine term" if asked.
    expect:
      - The same message as above is shown.
      - The term's ink is unchanged.
last_result:
  date: null
  checks: null
```

---

### TC-003 — Use a term (insert a reference)

```yaml
id: TC-003
title: Use a term (insert a reference)
traces_to:
  - REQ-020
  - REQ-021
  - REQ-022
  - CR-041 (no REQ — underline width is a visual/implementation detail, not
    user-facing plugin behavior)
  - B-073 (no REQ — same reason as CR-041 above; a narrow term specifically is
    what exposed the underline-width regression)
  - B-078 (no REQ — pen/host input robustness, not plugin behavior)
needs:
  - A note with 5 pages.
  - 'Term A near the top of page 1: write a short word, lasso it, press "Term
    Operations".'
steps:
  - On page 1, below term A, write a single short symbol (one or two strokes).
    Lasso it and press "Term Operations" — this is term B.
  - Go to page 2. Keep the pen selected.
  - do: Press "Terms" and tap term B with the pen.
    expect:
      - A copy of B's ink appears at a fixed insertion point.
      - The copy is underlined, with no ≝ marker.
      - The underline extends a little past the ink's edges, not tight against
        it.
      - No mark is left where the pen tapped.
  - do: Lasso-drag the inserted copy to a free spot on the page.
    expect: It stays underlined at its new position.
  - do: Press "Terms" and pick term A.
    expect: A's reference is underlined, its underline extending past the ink's
      edges as much as B's does.
  - Insert a reference to B on page 3, and a reference to A on each of pages 3,
    4 and 5.
  - On page 2, lasso A's reference and copy-paste it with the device's own copy
    and paste (not the plugin) to a free spot on the same page. Draw a small dot
    just above the pasted copy, to tell it from the original.
  - do: On page 5, insert one more reference to A, then erase that new reference's
      ink completely by hand.
    expect: Nothing is left behind — no stray marks at that spot.
last_result:
  date: 2026-12-20
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-004 — Go to a term via tap

```yaml
id: TC-004
title: Go to a term via tap; the spotlight takes the next tap or button press
traces_to:
  - REQ-030
  - REQ-032
  - REQ-033
  - REQ-034
  - REQ-110
  - B-078 (no REQ — pen/host input robustness, not plugin behavior)
needs:
  - A note with 3 pages.
  - 'Term A on page 1: write a short word, lasso it, press "Term Operations".
    Give it no definition.'
  - 'A reference to A on page 3: on page 3, press "Terms" and tap A, then lasso
    the inserted reference and drag it away from the centre of the page.'
steps:
  - do: On page 3, finger-tap the reference to A.
    expect:
      - The note opens page 1, and a spotlight follows without any further
        action — the rest of the screen dims, leaving only the term's area
        clear, with a thin outline.
      - Only one clear window shows (A has no definition yet).
  - do: Tap anywhere on the screen.
    expect: The spotlight goes away, and the tap does not reach the note (no page
      turn, no selection, no mark); the note responds normally right after.
  - do: Go back to page 3 and tap the reference to A again. While the spotlight
      shows, press "Terms" without dismissing it first.
    expect: 'The spotlight disappears and nothing else happens: no picker, no
      message, no "Busy — please wait."'
  - do: Press "Terms" again.
    expect: The picker opens normally.
  - do: Cancel. Finger-tap A's own ink on page 1, then dismiss the spotlight with a
      pen tap.
    expect: The spotlight goes away and no mark is left where the pen tapped.
last_result:
  date: 2026-12-17
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-012 — Assign a definition, then reassign it

```yaml
id: TC-012
title: Assign a definition through the choice pop-up, then reassign it
traces_to:
  - REQ-105
  - REQ-106
  - REQ-108
  - REQ-109
  - REQ-115
  - REQ-370
  - REQ-380
  - REQ-390
needs:
  - A note with 2 pages.
  - 'Term A in the upper half of page 1: write a short word, lasso it, press
    "Term Operations". Give it no definition.'
  - "A reference to A on page 2: on page 2, press \"Terms\" and tap A, then
    lasso the inserted reference and drag it away from the centre of the page.
    This is A's original reference."
steps:
  - On page 1, write a few words in the lower half of the page — this will be
    A's definition.
  - do: Lasso that ink together with A's ≝ marker and press "Term Operations".
    expect: A pop-up lists "Redefine term", "Assign definition", "Find usages", and
      Cancel.
  - do: Tap Cancel with the pen.
    expect: The pop-up closes, nothing on the page changes, and no dot is left where
      the pen tapped.
  - do: Lasso the same ink and marker again, press "Term Operations" and choose
      "Assign definition".
    expect: No refusal.
  - do: Finger-tap A's own ink.
    expect: The spotlight shows two separate clear windows — one around A's ink, one
      around the definition.
  - Dismiss. Write a few more strokes right next to the definition.
  - do: Lasso A's ≝ marker, the definition and the new strokes together, press "Term
      Operations", choose "Assign definition", then tap A's ink.
    expect: The definition window covers both the earlier definition and the new
      strokes — nothing discarded.
  - do: Dismiss. On page 2, finger-tap A's original reference (the one without the
      dot).
    expect: The note opens page 1, and the spotlight shows the same two separate
      windows.
last_result:
  date: 2026-12-20
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-016 — Detaching a definition keeps its ink as ordinary writing

```yaml
id: TC-016
title: Detaching a definition keeps its ink as ordinary writing, without asking
traces_to:
  - REQ-440
  - REQ-119
needs:
  - A note.
  - 'Term A in the upper half of page 1: write a short word, lasso it, press
    "Term Operations".'
  - "A's definition: write a few words in the lower half of page 1, lasso them
    together with A's ≝, press \"Term Operations\", choose \"Assign
    definition\"."
steps:
  - do: Dismiss the spotlight. On page 1, lasso just A's ≝ marker (no definition
      ink) and press "Term Operations".
    expect: A pop-up offers "Detach definition" and "Find usages".
  - do: Choose "Detach definition".
    expect: No confirmation is asked.
  - do: Finger-tap A's ink.
    expect: Only A's own window shows — no definition window.
  - do: Dismiss. Lasso A's ≝ marker together with the whole former definition and
      press "Term Operations".
    expect: The pop-up offers "Redefine term" — the former definition counts as
      ordinary writing.
  - do: Choose "Assign definition", then finger-tap A's ink.
    expect: Two windows show again, the second around the definition.
last_result:
  date: null
  checks: null
```

---

### TC-028 — Find usages from a term's marker; an entry spotlights its reference

```yaml
id: TC-028
title: A term's marker alone opens its usages list; an entry spotlights that
  reference on its page
traces_to:
  - REQ-070
  - REQ-072
  - REQ-031
  - REQ-210
  - REQ-065
  - REQ-280
  - REQ-360
  - REQ-410
needs:
  - A note with 3 pages.
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations". Give it no definition.'
  - 'A reference to B on each of pages 2 and 3: on each page, press "Terms" and
    tap B, then lasso the inserted reference and drag it to a free spot away
    from the centre of the page.'
steps:
  - do: Dismiss the spotlight. On page 1, lasso just B's ≝ marker and press "Term
      Operations".
    expect:
      - No choice pop-up appears.
      - "\"Working…\" shows during the scan, then a pop-up list headed by B's
        ink preview, with two entries: p. 2 and p. 3."
  - do: Tap the entry for page 3.
    expect:
      - The list closes and page 3 opens.
      - The spotlight's window is around exactly that reference, with the same
        margin a tapped term gets.
last_result:
  date: 2026-12-17
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-008 — Redefine via erase-first workflow

```yaml
id: TC-008
title: Redefine via erase-first workflow
traces_to:
  - REQ-040
  - REQ-041
  - REQ-044
  - REQ-045
  - REQ-046
  - REQ-104
  - REQ-107
  - REQ-109
  - REQ-020
  - REQ-023
needs:
  - A note with 3 pages.
  - 'Term A in the upper half of page 1, with free space around it: write a
    short word, lasso it, press "Term Operations".'
  - "A's definition: write a few words in the lower half of page 1, lasso them
    together with A's ≝, press \"Term Operations\", choose \"Assign
    definition\"."
  - 'A reference to A on each of pages 2 and 3: on each page, press "Terms" and
    tap A, then lasso the inserted reference and drag it to a free spot away
    from the centre of the page.'
  - "A pasted copy of A's reference on page 2 (the original): lasso the
    reference, copy and paste it with the device's own copy and paste to a free
    spot on page 2, then draw a small dot just above the copy."
steps:
  - Dismiss the spotlight. On page 1, erase A's own ink by hand, leaving its ≝
    marker and its definition. Write new ink in its place, not touching the ≝.
  - do: Lasso the new ink together with the ≝, press "Term Operations", choose
      "Redefine term", and watch the "Working…" indicator until it goes away.
    expect: The indicator's text changes more than once — first the scan ("Scanning
      page N of M…"), then the reference updates ("Updating references (page N
      of K)…").
  - do: Look at the term.
    expect:
      - The term shows the new ink.
      - The ≝ marker and underline fit the new ink — no leftover old-sized
        underline.
  - do: Finger-tap the term's new ink.
    expect: The spotlight shows at once on the new ink, with the definition's window
      around the unchanged definition.
  - do: Dismiss. Go to page 2.
    expect:
      - The original reference shows the new ink, underlined to match.
      - The pasted copy (under the dot) also shows the new ink, underlined — not
        gone, not partial, not the old ink.
  - do: Press "Terms".
    expect: A's preview shows the new ink only — no ≝ marker, no old ink.
last_result:
  date: 2026-12-20
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-009 — Redefine via extend workflow (old ink kept, new ink added)

```yaml
id: TC-009
title: Redefine via extend workflow (old ink kept, new ink added)
traces_to:
  - REQ-040
  - REQ-042
  - REQ-117
  - REQ-044
  - REQ-107
  - REQ-020
needs:
  - A note with 2 pages.
  - 'Term A in the upper half of page 1, with free space above it and on both
    sides: write a short word, lasso it, press "Term Operations".'
  - "A's definition: write a few words in the lower half of page 1, lasso them
    together with A's ≝, press \"Term Operations\", choose \"Assign
    definition\"."
  - "A reference to A on page 2: on page 2, press \"Terms\" and tap A, then
    lasso the inserted reference and drag it away from the centre of the page.
    Leave free space above it and to its right. This is A's original reference."
steps:
  - Close the list. To remember positions, draw two short vertical lines about 1
    cm above A on page 1, in line with its left and right edges, and one about 1
    cm above A's original reference on page 2, in line with its left edge. Keep
    these lines out of every lasso below.
  - On page 1, write new ink just right of A's ink, not touching the ≝.
  - do: Lasso A's ink, the ≝ and the new ink together, press "Term Operations",
      choose "Redefine term".
    expect:
      - The term shows the old and the new ink together — nothing deleted.
      - None of the term's ink moves; it stays between the two lines.
      - The marker and underline fit the combined ink.
  - do: Go to page 2.
    expect:
      - The original reference shows the same combined ink.
      - Its left edge is still at the line; it grew to the right.
  - do: Press "Terms".
    expect: A's preview shows the old and the new ink, every stroke, and no ≝.
  - Close the list. On page 1, write more new ink just left of A's ink, not
    touching the ≝.
  - do: Lasso A's ink, the ≝, the new ink and A's definition together, press "Term
      Operations", choose "Redefine term".
    expect: None of the term's earlier ink moves.
  - do: Finger-tap A's ink.
    expect: The spotlight shows two windows, the second still around the definition
      alone — the definition did not become part of the term's ink.
  - do: Dismiss. Press "Terms".
    expect: A's preview shows all of A's ink, every stroke — no ≝, no definition ink.
last_result:
  date: 2026-12-20
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-061 — A button press over a reference doesn't also tap it

```yaml
id: TC-061
title: Pressing Terms or Term Operations over a reference doesn't make the
  reference react
traces_to:
  - REQ-505
  - REQ-385
needs:
  - A note with 2 pages.
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations".'
  - 'A reference to B on page 2: on page 2, press "Terms" and tap B, then lasso
    the inserted reference and drag it away from the centre of the page.'
  - A few strokes of ordinary writing on page 2, apart from the reference.
steps:
  - Close the list. On page 2, open the sidebar's plugin list and note where the
    "Terms" button sits. Close the list.
  - Move B's reference on page 2 by lasso so it lies right under that spot. Turn
    to page 1 and back to page 2.
  - do: Open the plugin list and finger-tap "Terms" straight away.
    expect:
      - The term list opens.
      - No jump to page 1, no spotlight, no "This term no longer exists" message.
  - Close the term list.
  - do: Open the plugin list, wait about 5 seconds, finger-tap "Terms".
    expect:
      - The term list opens.
      - No jump to page 1, no spotlight, no "This term no longer exists" message.
  - Close the term list.
  - Lasso a few strokes so the lasso toolbar's "Term Operations" button lies
    right over B's reference (move the lasso box if needed).
  - do: Finger-tap "Term Operations".
    expect: No jump to page 1, no spotlight, no "This term no longer exists" message.
  - Close whatever Term Operations opened.
  - do: Finger-tap B's reference itself.
    expect: The note opens page 1 and shows the spotlight.
last_result:
  date: null
  checks: null
```

---

### TC-033 — Survives a page insert/delete elsewhere in the note

```yaml
id: TC-033
title: Survives a page insert/delete elsewhere in the note
traces_to:
  - REQ-092
  - REQ-020
needs:
  - A note with 2 pages.
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations".'
  - 'A reference to B on page 2: on page 2, press "Terms" and tap B, then lasso
    the inserted reference and drag it away from the centre of the page.'
steps:
  - do: Dismiss the spotlight. With the device's own page management, insert a
      page between pages 1 and 2. Go to the new page 3 (the former page 2) and
      tap B's reference.
    expect: The note opens B's page and shows the spotlight.
  - do: Delete the inserted page, go back to page 2, tap B's reference.
    expect: The note opens B's page and shows the spotlight.
  - do: Press "Terms".
    expect: B is still listed, with its preview.
last_result:
  date: null
  checks: null
```

---

### TC-007 — Repair terms fixes moved terms, lost links and previews in one run

```yaml
id: TC-007
title: Repair terms re-finds moved terms and definitions, gives references their
  link back and shows each term's current ink
traces_to:
  - REQ-160
  - REQ-161
  - REQ-162
  - REQ-163
  - REQ-164
  - REQ-490
  - B-036 (no REQ — pure hardware/robustness detail, not plugin behavior)
needs:
  - A note with 4 pages.
  - 'Term A in the upper half of page 1, with an empty spot elsewhere on the
    page to move it to: write a short word, lasso it, press "Term Operations".'
  - "A's definition: write a few words in the lower half of page 1, lasso them
    together with A's ≝, press \"Term Operations\", choose \"Assign
    definition\"."
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations".'
  - 'A reference to B on page 3: on page 3, press "Terms" and tap B, then lasso
    the inserted reference and drag it away from the centre of the page.'
steps:
  - Close the list. On page 1, draw a small cross just beside A, to remember its
    position. Lasso the whole term (its ink, underline and ≝), without the
    cross, and drag it to an empty spot on the page, well away from the cross.
    Then lasso A's definition and drag it to another empty spot.
  - On page 3, lasso B's reference and delete its link with the device's link
    tool — its ink stays, without underline.
  - On page 4, write "La" (a tall letter, then a low one), lasso it and press
    "Term Operations" — this is term C. Write an "s" after it. Put a small dot
    in the empty space above the "s", lower than the top of the "L".
  - do: Lasso "Las" without the dot, press "Term Operations" (choosing "Redefine
      term" if asked), then press "Terms".
    expect: C's entry does not show the old "La" ink.
  - Close the list. Erase the dot. Stay on page 4.
  - do: Press "Terms", then "Repair terms".
    expect:
      - A message, in the plugin's own view (not a native dialog), confirms the
        recheck has completed.
      - You are still on page 4.
  - do: Tap the message's OK with the pen.
    expect: No stray ink stroke is left on the page underneath.
  - do: Press "Terms".
    expect: C's preview shows "Las", without the dot.
  - do: Close the list. Go to page 3.
    expect: B's reference is underlined again.
  - do: Finger-tap it.
    expect: The note opens page 1 and shows the spotlight on B.
  - do: Dismiss. Finger-tap A at its new position.
    expect: The spotlight shows A and its definition, both at their new positions.
  - do: Dismiss. Finger-tap A's old, now-empty spot beside the cross.
    expect: Nothing happens.
last_result:
  date: 2026-12-17
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

## Group 2: Refusals

### TC-010 — A selection spanning two terms is refused

```yaml
id: TC-010
title: A selection spanning two terms is refused
traces_to:
  - REQ-111
  - REQ-118
needs:
  - A note.
  - 'Term A on page 1: write a short word, lasso it, press "Term Operations".'
  - 'Term B on page 1, close to A: write a single short symbol, lasso it, press
    "Term Operations".'
steps:
  - On page 1, write a few new strokes next to A.
  - do: Lasso A (ink and ≝), B (ink and ≝) and the new strokes together, press
      "Term Operations".
    expect:
      - Refused with a message asking to lasso one term at a time.
      - Neither A nor B changes.
last_result:
  date: null
  checks: null
```

---

### TC-017 — Assign refuses on a duplicated term

```yaml
id: TC-017
title: Assign refuses on a duplicated term
traces_to:
  - REQ-113
needs:
  - A note with 6 pages.
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations". Give it no definition.'
  - 'A reference to B on page 2: on page 2, press "Terms" and tap B, then lasso
    the inserted reference and drag it away from the centre of the page.'
steps:
  - On page 1, lasso B's own ink together with its ≝ marker, copy it, and paste
    the copy on page 6 — two physical copies now share one identity.
  - do: Lasso the copy's ≝ marker together with some fresh ink, press "Term
      Operations", choose "Assign definition".
    expect: Refused with "This term has more than one physical copy (pages …) —
      delete all but one before assigning a definition." No definition is
      assigned.
  - do: Delete the pasted copy on page 6. On page 1, lasso just B's ≝ marker and
      press "Term Operations".
    expect: B's usages list opens — no refusal.
last_result:
  date: null
  checks: null
```

---

### TC-002 — Define refuses non-stroke-only and mixed selections

```yaml
id: TC-002
title: Define refuses non-stroke-only and mixed selections, every time
traces_to:
  - REQ-091
  - REQ-140
  - REQ-141
  - B-057 (no REQ — view-lifecycle robustness/implementation detail, not plugin
    behavior)
  - B-045 (no REQ — same reason)
needs:
  - A note with 6 pages.
  - A few strokes of ordinary writing on page 6.
steps:
  - Close the list. On page 6, add a text box.
  - do: Lasso only the text box, press "Term Operations" and dismiss the message.
      Do this three times in a row, at your normal pace.
    expect:
      - Every time, a message asking to lasso handwriting instead shows fully
        rendered, with a visible OK button; nothing is defined.
      - After each dismissal, drawing works normally.
  - do: Lasso some handwritten strokes together with the text box, press "Term
      Operations".
    expect: Refused outright with a message explaining the mix — nothing is defined,
      the strokes are not used on their own.
last_result:
  date: null
  checks: null
```

---

## Group 3: A term moved to another page

### TC-022 — Tapping a reference to a moved term goes straight to it

```yaml
id: TC-022
title: Tapping a reference to a moved term goes straight to it and repairs all
  its references
traces_to:
  - REQ-030
  - REQ-032
  - REQ-093
  - REQ-101
  - REQ-102
  - REQ-104
  - REQ-109
  - REQ-130
  - REQ-131
  - REQ-135
needs:
  - A note with 6 pages.
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations".'
  - 'A reference to B on each of pages 2 and 3: on each page, press "Terms" and
    tap B, then lasso the inserted reference and drag it to a free spot away
    from the centre of the page.'
steps:
  - Dismiss the message. On page 1, draw a small circle just beside B, to
    remember its position. Cut
    B (its ink, underline and ≝), without the circle, and paste it onto page 6
    by hand (not via any plugin button).
  - do: Go to page 2 and finger-tap B's reference.
    expect:
      - While it works, the indicator first says the term is not where expected
        and it is looking for it (with a page count), then that the term was
        moved to page 6 and its references are being updated (with a page
        count).
      - The note ends on page 6 with the spotlight on B (page 1 may show briefly
        first).
      - No message appears, and no orphan marker is added to the reference.
  - do: Dismiss. Go to page 3 and finger-tap B's reference there.
    expect: The note goes straight to page 6 and shows the spotlight, with only a
      brief "Working…" flash.
  - do: Dismiss. Finger-tap B's own ink on page 6.
    expect: The spotlight shows.
  - do: Dismiss. On page 1, finger-tap beside the circle, where B used to be.
    expect: Nothing happens.
last_result:
  date: null
  checks: null
```

---

## Group 4: Orphaned references

### TC-020 — Tapping an orphaned reference marks it and explains why

```yaml
id: TC-020
title: Tapping an orphaned reference marks it and explains why
traces_to:
  - REQ-050
  - REQ-051
  - REQ-052
  - REQ-053
  - REQ-054
needs:
  - A note with 6 pages.
  - 'Term A in the upper half of page 1: write a short word, lasso it, press
    "Term Operations".'
  - "A's definition: write a few words in the lower half of page 1, lasso them
    together with A's ≝, press \"Term Operations\", choose \"Assign
    definition\"."
  - "A reference to A on page 2: on page 2, press \"Terms\" and tap A, then
    lasso the inserted reference and drag it away from the centre of the page.
    This is A's original reference."
  - "A pasted copy of A's reference on page 2 (the original): lasso the
    reference, copy and paste it with the device's own copy and paste to a free
    spot on page 2, then draw a small dot just above the copy."
  - 'Term B on page 6: write a single short symbol, lasso it, press "Term
    Operations".'
steps:
  - On page 1, draw a small square just beside A, to remember where it is.
    Erase A's own ink and ≝ by hand (not via any plugin button), leaving its
    definition. On page 6, erase B's own ink and ≝ the same way. Every reference
    to A and B is now orphaned.
  - do: Go to page 2 by swiping only, then tap a spot that misses every
      reference.
    expect: No marker appears, after the swipe or after the tap.
  - do: Finger-tap A's original reference (without the dot).
    expect: The note opens page 1 with a message saying the term no longer exists
      and that this is where it used to be (beside the square).
  - do: Dismiss the message and go back to page 2.
    expect:
      - The reference you tapped shows a ⚠ marker.
      - The pasted copy (under the dot) shows no marker.
  - do: Tap the same reference again, dismiss the message, and go back to page 2.
    expect: The reference still has only one ⚠ marker.
  - do: Finger-tap the pasted copy, dismiss the message, and go back to page 2.
    expect: The pasted copy now has its own ⚠ marker.
last_result:
  date: null
  checks: null
```

---

### TC-025 — Find orphans shows a navigable list of orphaned references

```yaml
id: TC-025
title: Find orphans shows a navigable list of orphaned references
traces_to:
  - REQ-023
  - REQ-024
  - REQ-031
  - REQ-060
  - REQ-061
  - REQ-063
  - REQ-064
  - REQ-065
  - REQ-104
  - REQ-210
  - REQ-280
  - REQ-300
  - REQ-480
  - B-078 (no REQ — pen/host input robustness, not plugin behavior)
needs:
  - A note with 6 pages.
  - 'Term A on page 1: write a short word, lasso it, press "Term Operations".'
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations".'
  - 'A reference to A on each of pages 2, 3, 4 and 5: on each page, press
    "Terms" and tap A, then lasso the inserted reference and drag it to a free
    spot away from the centre of the page.'
  - 'A reference to B on each of pages 2 and 3: on each page, press "Terms" and
    tap B, then lasso the inserted reference and drag it to a free spot away
    from the centre of the page.'
  - "A pasted copy of A's reference on page 2 (the original): lasso the
    reference, copy and paste it with the device's own copy and paste to a free
    spot on page 2, then draw a small dot just above the copy."
  - A word of ordinary writing just left of A's reference on page 4.
  - "A and B gone: on page 1, erase the ink and ≝ of both by hand. Don't tap any
    reference afterwards."
steps:
  - do: Go to page 6. Press "Terms", then "Find orphans", and watch the "Working…"
      indicator.
    expect:
      - No "Busy — please wait." shows between the two presses.
      - '"Working…" appears at once and names its progress (e.g. "Marking orphan N
        of M on page X of Y").'
  - do: Look at the list that appears.
    expect:
      - "The list is grouped by term: each group starts with a grey header
        showing the term's ink preview (or \"Deleted term\") and its number of
        references — 5 for A (pages 2, 2, 3, 4, 5), 2 for B (pages 2, 3)."
      - Each orphaned reference is its own entry labeled "p. N", showing the
        reference with what is written to its left and right; the two on page 2
        for A are two separate entries.
      - No page was added to the note (it still has 6 pages).
  - Write down the time.
  - do: With the pen, tap the entry for B's reference on page 3.
    expect:
      - The list closes and page 3 opens.
      - The spotlight's window is around exactly that orphaned reference.
      - No mark is left where the pen tapped.
  - do: Dismiss. Go to page 5.
    expect: A's reference already shows a ⚠ marker, without being tapped.
last_result:
  date: 2026-12-17
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-023 — Recover an orphaned term from one of its own references

```yaml
id: TC-023
title: Recover an orphaned term from one of its references; leftover ink is
  ordinary writing
traces_to:
  - REQ-094
  - REQ-095
  - REQ-096
  - REQ-097
  - REQ-098
  - REQ-099
  - REQ-109
  - REQ-114
  - REQ-142
  - REQ-340
needs:
  - A note with 5 pages.
  - 'Term A in the upper half of page 1: write a short word, lasso it, press
    "Term Operations".'
  - "A's definition: write at least three separate words in the lower half of
    page 1, lasso them together with A's ≝, press \"Term Operations\", choose
    \"Assign definition\"."
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations".'
  - 'A reference to A on each of pages 2, 3, 4 and 5: on each page, press
    "Terms" and tap A, then lasso the inserted reference and drag it to a free
    spot away from the centre of the page.'
  - "A reference to B on page 2, close enough to A's to lasso both together:
    press \"Terms\" and tap B, then lasso the inserted reference and drag it
    there."
  - "A pasted copy of A's reference on page 2 (the original): lasso the
    reference, copy and paste it with the device's own copy and paste to a free
    spot on page 2, then draw a small dot just above the copy."
  - "A and B gone: on page 1, erase the ink and ≝ of both by hand, leaving A's
    definition."
  - 'A ⚠ on every reference: press "Terms", then "Find orphans", and close the
    list.'
steps:
  - do: On page 1, lasso one word of A's old definition (leave the rest untouched)
      and press "Term Operations".
    expect: A brand-new term is defined from it — no refusal. Call it D.
  - do: Lasso another word of A's old definition together with D's ≝ and press
      "Term Operations", choosing "Assign definition" if asked. Then finger-tap
      D's ink.
    expect: The word is accepted as D's definition — the spotlight's second window is
      around it.
  - do: Dismiss. On page 2, lasso A's original reference and B's reference together
      and press "Term Operations".
    expect: Refused with a message asking to select references to only one term at a
      time — nothing created.
  - do: On page 3, lasso A's reference alone, press "Term Operations", and decline
      the confirmation.
    expect: A confirmation is asked first; declining changes nothing.
  - do: Do it again and confirm.
    expect: A new term is created from a copy of that reference's ink, centered on
      page 3 — no new ink needed.
  - do: Finger-tap the recreated term's ink on page 3.
    expect: The spotlight shows at once on the recreated ink, with only one window —
      the old definition is not carried over.
  - do: Dismiss. Lasso A's reference on page 3 again and press "Term Operations".
    expect: Nothing is created or changed; a message says this is a reference and
      points at tapping it to go to the term.
  - do: Visit pages 2, 4 and 5.
    expect: None of A's references shows a ⚠ marker any more.
  - do: On page 2, finger-tap A's original reference, then the pasted copy; on page
      5, finger-tap A's reference.
    expect: Each tap goes to the recreated term on page 3.
  - Cut the recreated term (ink, underline and ≝) and paste it on page 1, next
    to what is left of A's old definition.
  - do: On page 4, finger-tap A's reference.
    expect: The note opens page 1 and the spotlight shows only one window — the old
      definition is not attached, even on the same page.
last_result:
  date: null
  checks: null
```

---

### TC-027 — A result list reopens quickly, shows its age, refreshes and closes

```yaml
id: TC-027
title: A result list reopens quickly, shows its age, refreshes and closes
traces_to:
  - REQ-220
  - REQ-240
  - REQ-250
  - REQ-260
  - REQ-310
needs:
  - A note with 3 pages.
  - 'Term A on page 1: write a short word, lasso it, press "Term Operations".'
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations".'
  - 'A reference to A on page 2: on page 2, press "Terms" and tap A, then lasso
    the inserted reference and drag it away from the centre of the page.'
  - 'A reference to B on page 3: on page 3, press "Terms" and tap B, then lasso
    the inserted reference and drag it away from the centre of the page.'
  - "A and B gone: on page 1, erase the ink and ≝ of both by hand."
  - 'A list of orphans gathered earlier: press "Terms", then "Find orphans",
    write down the time (the steps call this the Find orphans case), and close
    the list.'
  - "A recovered: on page 2, lasso A's reference, press \"Term Operations\" and
    confirm. Then wait until at least two minutes have passed since the time you
    wrote down."
steps:
  - do: Dismiss the spotlight. Note the page you are on, then press "Terms" →
      "Find orphans".
    expect:
      - The list shows within about a second, with an "Updated … ago" line
        matching roughly the time you wrote down in the Find orphans case.
      - A's group is gone; only B's is left.
  - do: Press Refresh.
    expect: '"Working…" shows, then the list again with "Updated just now".'
  - do: Press Close.
    expect: The list closes and you are still on the page you noted.
last_result:
  date: null
  checks: null
```

---

## Group 5: Environment

### TC-032 — Persistence across restart

```yaml
id: TC-032
title: Persistence across restart
traces_to:
  - REQ-080
needs:
  - "The test note: a note with 4 pages."
  - 'Term A on page 1: write a short word, lasso it, press "Term Operations".'
  - 'A reference to A on page 4: on page 4, press "Terms" and tap A, then lasso
    the inserted reference and drag it away from the centre of the page.'
steps:
  - Press "Terms" and write down how many terms the picker lists. Cancel.
  - Power off the device (or force-stop the note app), power it back on, and
    reopen the test note.
  - do: Press "Terms".
    expect: The picker lists the same number of terms, with their previews.
  - do: Cancel. On page 4, finger-tap A's reference.
    expect: The note opens page 1 and shows the spotlight on A.
last_result:
  date: null
  checks: null
```

---

### TC-035 — A copied, then renamed, note gets its terms back

```yaml
id: TC-035
title: A copied, then renamed, note gets its terms back, with their previews
traces_to:
  - REQ-100
  - REQ-164
needs:
  - "The test note: a note with 4 pages."
  - 'Term A on page 1: write a short word, lasso it, press "Term Operations".'
  - 'Term B on page 1: write a single short symbol, lasso it, press "Term
    Operations".'
  - 'A reference to A on page 4: on page 4, press "Terms" and tap A, then lasso
    the inserted reference and drag it away from the centre of the page.'
  - 'The number of terms in the note: press "Terms", count the terms listed,
    write the number down (the steps call this the restart case), and cancel.'
steps:
  - Close the note. Copy the test note's `.note` file directly (the device's
    file manager or any copy method other than Supernote's own "duplicate note")
    — this is the copy.
  - do: Open the copy and press "Terms".
    expect: A message says how many terms were found in the note and recovered — the
      number you wrote down in the restart case — and does not ask to press
      Repair terms.
  - do: Dismiss the message.
    expect: The Terms list shows every recovered term with its ink preview.
  - do: Close the list. On page 4, finger-tap A's reference.
    expect: The note opens page 1 and shows the spotlight.
  - do: Dismiss. Press "Terms" again.
    expect: The "recovered" message does not show again.
  - Close the list and the copy. Rename the copy in the file manager.
  - do: Open the renamed copy. Before pressing any plugin button, on page 4,
      finger-tap A's reference.
    expect:
      - No message appears.
      - No ⚠ appears next to the reference on page 4.
  - do: Press "Terms".
    expect: A message says how many terms were found in the note and recovered.
  - do: Dismiss the message.
    expect: The Terms list shows every term with its ink preview.
last_result:
  date: null
  checks: null
```

---

### TC-054 — A new note: empty picker, own terms only, pages deleted

```yaml
id: TC-054
title: A new note starts with no terms, and keeps a term working after pages
  before it are deleted
traces_to:
  - REQ-500
  - REQ-090
  - REQ-080
  - B-057 (no REQ — view-lifecycle robustness/implementation detail, not plugin
    behavior)
  - B-045 (no REQ — same reason)
needs:
  - 'The test note: any other note with at least one term (write a short word,
    lasso it, press "Term Operations").'
steps:
  - Create a new note with 4 pages.
  - do: Press "Terms", then Cancel. Do this three times in a row, at your normal
      pace.
    expect:
      - Every time, the picker opens fully rendered and says no terms are
        defined, in place of the list — none of the test note's terms; "Find
        orphans", "Repair terms" and "Cancel" are there.
      - After each Cancel, drawing works normally.
  - On page 4, write a short word, lasso it and press "Term Operations".
  - Using the device's own page management, delete pages 1 and 2, without using
    the plugin in between. The note now has 2 pages, and the term is on page 2.
  - do: Press "Terms", look at the term, then tap it to insert a reference.
    expect: The term is listed with a working preview, and the reference is
      inserted.
last_result:
  date: null
  checks: null
```

---

### TC-039 — Permissions: asked first, cancelled if refused, settings grant works

```yaml
id: TC-039
title: An operation without permission asks for it, is cancelled if not granted,
  and works once granted in the device settings
traces_to:
  - REQ-170
  - REQ-180
  - REQ-200
needs:
  - 'The test note: a note with at least one term (write a short word, lasso it,
    press "Term Operations").'
steps:
  - In the device settings, remove all of the plugin's permissions.
  - do: Open the test note. Press "Terms".
    expect: A permission dialog shows before anything else happens.
  - do: Press Cancel.
    expect: The action is cancelled — no message, nothing inserted — and the
      plugin's other buttons still respond afterward.
  - do: Press "Terms" again.
    expect: The permission dialog shows again.
  - do: From the dialog, go to the device settings, grant all the plugin's
      permissions, then return to the note.
    expect: No message shows, and nothing was inserted.
  - do: Without restarting the plugin or the device, press "Terms" and insert a
      reference to a term.
    expect: The reference is inserted, with no permission dialog.
last_result:
  date: null
  checks: null
```

---

### TC-052 — A long term list scrolls inside the picker

```yaml
id: TC-052
title: With many terms, the picker's list scrolls and its buttons stay in view
traces_to:
  - REQ-480
  - REQ-490
needs:
  - "The long-list note: a note with 15 or more terms, kept on the tablet from
    run to run. Step 1 says how to create it if it's missing."
steps:
  - Open the long-list note — a note kept on the tablet from run to run, holding
    15 or more terms. If it doesn't exist yet, create it once (define terms
    until the picker no longer grows when opened) and keep it.
  - do: Press "Terms" and scroll the list to its end.
    expect: The list scrolls inside its frame; "Find orphans", "Repair terms" and
      "Cancel" stay inside the pop-up the whole time.
last_result:
  date: null
  checks: null
```

---

## Group 6: Verification entries (no manual steps)

### TC-021 — A tap intercepted by other UI is handled honestly either way

```yaml
id: TC-021
title: A tap intercepted by other UI is handled honestly either way
traces_to:
  - REQ-120
  - REQ-121
known_limitation: Other on-screen UI catching the same tap can't be caused by
  hand (with the tablet's own panel open, the tap never reaches the plugin), so
  how the tablet shows the message in that state stays unchecked.
verification:
  methods:
  - method: test
    manual: TC-020
  - method: test
    automated:
    - test/actions/intercepted-tap.test.ts — term gone, arrival not confirmed
      gives a ⚠ and a message with no claim about where the user was taken
    - test/actions/intercepted-tap.test.ts — the term's page can't be read gives
      no ⚠ and no message
  - method: inspection
    of: src/index.ts onMotionUp, the confirmed-gone branch
    checklist: the ⚠ and the message go through the same calls whether or not
      arrival was confirmed; only the message text depends on it
  argument: TC-020 shows the message and ⚠ on-device through the same calls; which
    text is shown, and staying silent when nothing can be confirmed, are JS
    decisions covered by the automated tests.
```

---

### TC-026 — Find Orphans with no orphans says so

```yaml
id: TC-026
title: Find Orphans with no orphans says so
traces_to:
- REQ-270
verification:
  methods:
  - method: test
    manual: TC-025
  - method: test
    automated:
    - test/actions/result-lists.test.ts — no orphans gives an empty list
    - test/actions/results-view.test.tsx — empty orphan list says so
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: result lists'
  argument: The list view is shown manually on this path (TC-025); the empty result
    and its text are decided in JS and tested automatically.
```

---

### TC-029 — Find Usages with no usages, and after inserting a reference

```yaml
id: TC-029
title: Find Usages with no usages, and after inserting a reference
traces_to:
- REQ-076
- REQ-320
verification:
  methods:
  - method: test
    manual: TC-028
  - method: test
    automated:
    - test/actions/result-lists.test.ts — empty list; inserting a reference drops
      the saved list
    - test/actions/results-view.test.tsx — empty usages list says so
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: result lists'
  argument: The usages list opens manually in TC-028; its empty text and the rescan
    after an insert are JS decisions, tested automatically.
```

---

### TC-041 — A recovered orphan leaves the orphan list

```yaml
id: TC-041
title: A recovered orphan leaves the orphan list
traces_to:
- REQ-310
verification:
  methods:
  - method: test
    manual: TC-027
  - method: test
    automated:
    - test/actions/result-lists.test.ts — recovering an orphaned term removes it
      from the saved list
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: result lists'
  argument: Reopening a saved list is shown manually (TC-027); removing the recovered
    term from it is a JS decision, tested automatically.
```

---

### TC-042 — Redefining a term updates its usages list

```yaml
id: TC-042
title: Redefining a term updates its usages list
traces_to:
- REQ-330
verification:
  methods:
  - method: test
    manual: TC-028
  - method: test
    automated:
    - test/actions/result-lists.test.ts — redefining the term drops its saved list
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: result lists'
  argument: A freshly gathered usages list, from the lasso path, is shown manually
    in TC-028; dropping the saved list on redefine, so the next request gathers
    fresh, is a JS decision tested automatically.
```

---

### TC-043 — Redefine and Find Usages refuse a term with two physical copies

```yaml
id: TC-043
title: Redefine and Find Usages refuse a term with two physical copies
traces_to:
- REQ-048
- REQ-078
verification:
  methods:
  - method: test
    manual: TC-017
  - method: test
    automated:
    - test/actions/duplicate-refusal.test.ts
    - test/unit/refusals.test.ts
  - method: inspection
    of: all source files
    checklist: test/structure/shared-paths.test.ts — the refusal is worded only
      in duplicateCopiesRefusal
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: duplicate-copies refusal'
  argument: TC-017 shows the refusal message on the tablet for assigning a
    definition; redefining and finding usages go through the same Term
    Operations handler and message path with the same helper, and each refusal
    is tested automatically.
```

---

### TC-044 — Every button and tap asks for permission first and cancels if not granted

```yaml
id: TC-044
title: Every button and tap asks for permission first and cancels if not granted
traces_to:
- REQ-170
- REQ-180
verification:
  methods:
  - method: test
    manual: TC-039
  - method: test
    automated:
    - test/structure/permission-gate.test.ts
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: permission gate'
  argument: TC-039 shows the dialog and cancellation on the tablet for Insert
    Reference; every other entry point is tested to ask first and to touch nothing
    when not granted, and the test fails if an entry point is added without being
    covered.
```

---

### TC-045 — Markers and outlines land on the ink whatever scale its strokes carry

```yaml
id: TC-045
title: Markers and outlines land on the ink whatever scale its strokes carry
traces_to:
- REQ-050
verification:
  methods:
  - method: test
    manual: TC-020
  - method: test
    automated:
    - test/unit/coordinates.test.ts
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: screen positions from
      the page scale'
  argument: TC-020 shows marker placement on the tablet for ordinary ink; the conversion
    is shared by every placement, cannot take a stroke's own scale, and is tested
    for foreign-scale strokes against on-device data.
```

---

### TC-048 — A single applicable operation runs directly

```yaml
id: TC-048
title: When only one operation applies, it runs without a choice
traces_to: [REQ-360, REQ-400, REQ-410, REQ-450]
verification:
  methods:
    - {method: test, manual: TC-001}
    - {method: test, manual: TC-028}
    - {method: test, manual: TC-023}
    - {method: test, automated: ["REQ-400: plain handwriting → define", "REQ-410: the marker alone, term without definition → find usages only", "REQ-450: references only → the recover / live-reference path", "REQ-360/400: plain handwriting is defined at once, no choice"]}
    - {method: analysis, by: 'DECISIONS.md 2026-12-08 — Verification argument: Term Operations'}
  argument: Which operations a selection offers is decided by classify alone
    (automated, every kind of selection); a single one runs without the
    pop-up (automated). On the tablet, each single-operation path is seen
    once in its own manual case — define (TC-001), usages (TC-028), recover
    with its confirmation (TC-023).
```

---

### TC-050 — Which operations a selection offers

```yaml
id: TC-050
title: Each kind of selection offers the right operations
traces_to: [REQ-410, REQ-420, REQ-423, REQ-426, REQ-430, REQ-433, REQ-440]
verification:
  methods:
    - {method: test, manual: TC-012}
    - {method: test, automated: ["REQ-410/423: own ink without marker, nothing else → keep-only redefine, find usages", "REQ-420: own ink + new ink, no marker → redefine, find usages", "REQ-423/426: marker + some of the own ink, no new ink → keep-only redefine, labelled", "REQ-423: a stroke erased by hand first, the rest + marker → keep-only redefine (B-083)", "REQ-420/430: marker + new ink → redefine, assign, find usages", "REQ-433: marker + part of the definition → assign, find usages", "REQ-440: marker alone, term with a definition → detach, find usages", "REQ-423: all of the own ink + marker, no new ink → keep-only redefine too"]}
    - {method: test, automated: ["index.js registers exactly one lasso-toolbar button (REQ-350)", "the choice pop-up is only opened with classify's operations"]}
    - {method: analysis, by: 'DECISIONS.md 2026-12-08 — Verification argument: Term Operations'}
  argument: The pop-up lists exactly what classify returns (structure check),
    and classify's output for every kind of selection is tested
    automatically; the pop-up's rendering and choosing are seen once on the
    tablet (TC-012).
```

---

### TC-051 — Detaching a definition

```yaml
id: TC-051
title: Detaching a definition keeps its ink as ordinary writing, without asking
traces_to: [REQ-440, REQ-119]
verification:
  methods:
    - {method: test, manual: TC-016}
    - {method: test, automated: ["REQ-380/440: choosing Detach definition detaches it without asking"]}
  argument: TC-016 walks the whole detach on the tablet; the automated test
    adds that no confirmation is asked and the definition is gone.
```

---

### TC-056 — A redefine keeps references on the page

```yaml
id: TC-056
title: A redefine keeps every reference on its page, where it was
traces_to: [REQ-049]
verification:
  methods:
    - {method: test, manual: TC-008}
    - {method: test, automated: ["repeated redefines leave each reference where it is (no drift)", "REQ-049: a redefine never puts a reference past the page edge"]}
  argument: Placement is the plugin's own maths (automated, against the edge
    and over repeated redefines); TC-008 sees a redefine's references on the
    tablet.
```

---

### TC-057 — Every link-writing path leaves working links

```yaml
id: TC-057
title: Every operation that writes references leaves each with one working link
traces_to: [REQ-022, REQ-046, REQ-340, REQ-162, REQ-163]
verification:
  methods:
    - {method: test, manual: TC-003}
    - {method: test, manual: TC-008}
    - {method: test, manual: TC-022}
    - {method: test, manual: TC-023}
    - {method: test, manual: TC-007}
    - {method: test, automated: [test/actions/ref-links.test.ts]}
    - {method: test, automated: ["only refLinks.ts builds reference links", "only strokeLink.ts creates link elements"]}
    - {method: analysis, by: 'DECISIONS.md 2026-12-09 — Verification argument: one link writer'}
  argument: All six paths write links through one writer (structure check);
    its handling of every known tablet quirk is tested on each path
    (automated grid); link writing depends on the tablet, so each path keeps
    its own manual check (copy-pasted references within TC-008, Repair
    terms within TC-007).
```

---

### TC-059 — Repair terms gives every term its preview back

```yaml
id: TC-059
title: Repair terms gives every term its preview back
traces_to:
  - REQ-164
verification:
  methods:
    - {method: test, manual: TC-035}
    - {method: test, manual: TC-007}
    - {method: test, manual: TC-008}
    - {method: test, manual: TC-028}
    - {method: test, automated: [repair-previews.test.ts, preview-capture.test.ts, rough-preview.test.ts, "shared-paths.test.ts — Repair terms restores previews via repairPreviews → captureTermPreview", "shared-paths.test.ts — redefine, recover and Repair capture a term preview via captureTermPreview"]}
    - {method: analysis, by: "DECISIONS.md 2026-12-09 — Verification argument: Repair terms previews; DECISIONS.md 2026-12-10 — B-090 (its Verification argument); DECISIONS.md 2026-12-15 — CR-068"}
  argument: Finding a term's existing image again is shared by recovery and
    Repair terms (findPreviewPaths); it is tested by hand through recovery
    (TC-035), and for Repair terms by repair-previews.test.ts. A term whose ink changed after a redefine with no preview
    is recaptured, tested by hand (TC-007); its capture is the
    same one Redefine uses (TC-008 checks the preview), its page jump the
    same one a result-list pick uses (TC-028), and the automated tests
    cover which terms are captured, on which page, and the return to the
    starting page; the structure check keeps Repair on those shared parts.
```

---

### TC-062 — Arrival not confirmed after a tap

```yaml
id: TC-062
title: When arrival on the term's page can't be confirmed, the user is told
  how to recover
traces_to:
  - REQ-035
verification:
  methods:
    - {method: test, automated: ["jump to the new page not confirmed → the REQ-035 message"]}
    - {method: inspection, of: "src/index.ts onMotionUp", checklist: "every not-landed outcome (first navigation and the moved-term follow-up) shows NOT_LANDED_MESSAGE"}
  argument: >-
    A failed arrival can't be provoked on the tablet on demand. What the
    plugin decides once it happens is ours. Both tap outcomes that report
    not landed show the same message (inspection), and the moved-term one is
    tested end to end against the fake tablet.
```

---

### TC-065 — Busy notice when a button is pressed during an operation

```yaml
id: TC-065
title: Pressing a button while an operation runs shows a Busy notice that
  goes away on its own
traces_to:
  - REQ-103
verification:
  methods:
    - {method: test, automated: ["REQ-103: Terms pressed while an operation runs says Busy, then closes on its own"]}
    - {method: inspection, of: "src/index.ts handleTermsButton, handleInspectOrphansButton, handleRepairButton", checklist: "each of the Terms pop-up's buttons refuses a press while busy with the same showBusyNotice('Busy — please wait.')"}
  argument: >-
    Every operation shows the plugin pop-up, which takes all touches, so a
    second press can't be made by hand on the tablet. What the plugin does
    with such a press is ours: the automated test shows the notice, its
    text, that it closes itself and that the running operation is left
    alone; inspection shows every button refuses through the same notice.
```

---

### TC-066 — The user's ink is never removed before its copy is on the page

```yaml
id: TC-066
title: The user's ink is never removed before its copy is on the page
traces_to:
- B-102 (no REQ — write-robustness against the tablet reporting success without writing, not a user-facing behaviour)
known_limitation: A write that reports success but lands nothing can't be
  caused on the tablet on demand.
verification:
  methods:
  - method: test
    manual: TC-001
  - method: test
    automated:
    - test/actions/ink-safety.test.ts — dropped insert keeps the ink on define,
      redefine and assign, and on a reference page during redefine
    - test/actions/ink-safety.test.ts — a copy that fails to build, or a stroke
      that can't be read, refuses with the note unchanged
    - test/structure/ink-safety.test.ts — every delete of originals follows the
      shared copy check
  - method: analysis
    by: DECISIONS.md 2026-12-16 — B-102 Delete the user's ink only once its
      copies are confirmed
  argument: TC-001 and TC-012 show on-device that the
    read-back finds the copies on the normal path; keeping the ink when they
    are missing is a JS decision, tested on every path, and the structure
    check keeps every path going through it.
```
