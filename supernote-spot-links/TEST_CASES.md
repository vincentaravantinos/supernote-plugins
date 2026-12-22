# Test Cases

The run order is the file order (also listed in `scripts/test-order.txt`).
The whole run uses one test note with 4 pages, set up in the first cases
and reused by every later case:
- Spot S on page 1 (a short word), with a link to it from word L on
  page 2.
- Spot T on page 3 (another short word), used by the cases that copy
  a spot.

Install the build on a fresh tablet state: no SpotLinks installed before,
so the first button press asks for permission.

---

## Group 1: Spots

### TC-017 — Permissions

```yaml
id: TC-017
title: An operation without permission asks for it, and is cancelled if refused
traces_to: [REQ-800, REQ-810]
needs:
  - "SpotLinks without its permission: remove the plugin under Settings → Apps →
    Plugins, then install it again."
steps:
  - Create a new note with 4 pages — the test note for the whole run. On page 1,
    write a short word — this is S.
  - do: Lasso S and press "Spot".
    expect: A permission dialog shows before anything else happens.
  - do: Refuse the permission.
    expect:
      - Nothing else happens; S is unchanged.
      - The lasso toolbar still shows "Spot".
  - do: Lasso S, press "Spot" again and this time grant the permission.
    expect: The plugin carries on with the next step of its own (a pop-up or a
      message), with no second permission dialog.
  - Close whatever the plugin shows without choosing anything.
last_result:
  date: 2026-12-21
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

### TC-001 — The Spot button and its pop-up

```yaml
id: TC-001
title: The plugin's only button, its pop-up, and closing it
traces_to: [REQ-010, REQ-030, REQ-050, REQ-080, REQ-090]
needs:
  - A note.
  - "Word S on page 1, with free space to its right: write a short word. Don't
    make it a spot."
steps:
  - do: Lasso S and look at the lasso toolbar.
    expect: The plugin shows exactly one button, "Spot".
  - do: Open the toolbar.
    expect: It has no SpotLinks button.
  - do: Lasso S and press "Spot".
    expect: A pop-up lists "Create spot" and "Link to spot".
  - do: Close the pop-up without choosing, tapping its close control with the
      pen.
    expect:
      - S is unchanged, with no marker next to it.
      - No mark is left where the pen tapped.
last_result:
  date: 2026-12-21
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
```

### TC-004 — Create a spot

```yaml
id: TC-004
title: Create a spot
traces_to: [REQ-040, REQ-200, REQ-210]
needs:
  - A note.
  - "Word S on page 1, with free space to its right: write a short word. Don't
    make it a spot."
steps:
  - do: Lasso S, press "Spot" and choose "Create spot".
    expect:
      - A ⊙ marker sits right of S, vertically centered on it, fully visible.
      - S itself is still on the page.
last_result:
  date: 2026-12-21
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-021 — Nothing to do on an unchanged spot

```yaml
id: TC-021
title: Lassoing a spot as it is, or only its ⊙, says there is nothing to do
traces_to: [REQ-100, REQ-140]
needs:
  - A note.
  - 'Spot S on page 1, with free space around it: write a short word, lasso it,
    press "Spot", choose "Create spot".'
steps:
  - Note where S's ⊙ sits (e.g. mark the spot just above it with a small dot).
  - do: Lasso S with its ⊙ and press "Spot".
    expect:
      - No list of operations to choose from shows.
      - A message says there is nothing to do.
  - do: Close the message.
    expect: S still has exactly one ⊙, at the marked place.
  - do: Lasso only S's ⊙ (none of S's ink) and press "Spot".
    expect:
      - No list of operations to choose from shows.
      - A message says there is nothing to do.
  - do: Close the message and erase the dot.
    expect: S still has exactly one ⊙, right of it.
last_result:
  date: 2026-12-21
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

### TC-018 — Tap the ⊙ to see the spot

```yaml
id: TC-018
title: Tapping a spot's ⊙ spotlights that spot in place
traces_to:
  - REQ-510
  - REQ-520
needs:
  - A note.
  - 'Spot S on page 1, with free space around it: write a short word, lasso it,
    press "Spot", choose "Create spot".'
steps:
  - do: Finger-tap S's ⊙.
    expect:
      - The page stays the same.
      - At once, the rest of the screen is dimmed and only S is left clear, with
        a thin outline around it.
  - do: Tap anywhere with the pen.
    expect:
      - The spotlight goes away.
      - No mark is left where the pen tapped.
last_result:
  date: 2026-12-22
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

### TC-005 — No room for the marker

```yaml
id: TC-005
title: No room for the ⊙ at the right edge
traces_to: [REQ-220]
needs:
  - A note with 4 pages.
steps:
  - On page 4, write a short word whose last stroke touches the right edge of
    the page.
  - do: Lasso it, press "Spot" and choose "Create spot".
    expect:
      - A message says there is no room for the ⊙ and asks to move the ink
        further left.
      - The word has no ⊙.
  - Erase that word.
last_result:
  date: 2026-12-21
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-006 — Redefine a spot

```yaml
id: TC-006
title: Redefine grows and shrinks a spot; the ⊙ follows
traces_to:
  - REQ-210
  - REQ-300
  - REQ-310
needs:
  - A note.
  - 'Spot S on page 1, with free space around it: write a short word, lasso it,
    press "Spot", choose "Create spot".'
steps:
  - On page 1, write a second short word E right of S's ⊙, on the same line.
  - do: Lasso S, its ⊙ and E together, press "Spot" (choose "Redefine spot" if
      asked).
    expect: One ⊙ sits right of E, vertically centered on S and E together; the old
      ⊙ is gone.
  - do: Finger-tap the ⊙.
    expect: The spotlight leaves S and E clear.
  - Tap to dismiss the spotlight.
  - do: Lasso only S and the ⊙ (not E), press "Spot" (choose "Redefine spot" if
      asked).
    expect: The ⊙ sits right of S again; E has no ⊙.
  - do: Lasso E alone and press "Spot".
    expect: The pop-up offers "Create spot" — E is plain handwriting again.
  - Close the pop-up and erase E.
last_result:
  date: 2026-12-21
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

### TC-002 — Two spots refused

```yaml
id: TC-002
title: Two spots are refused
traces_to: [REQ-120]
needs:
  - A note with 3 pages.
steps:
  - On page 3, write a short word — this is T. Lasso it, press "Spot" and
    choose "Create spot".
  - Write a third word on page 3 and make it a spot the same way.
  - do: Lasso both new spots with their ⊙s and press "Spot".
    expect:
      - A message asks to lasso one spot at a time.
      - Each of the two spots still has its own ⊙ next to it.
  - Erase the third word and its ⊙.
last_result:
  date: 2026-12-21
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

## Group 2: Links

### TC-007 — Link to a spot

```yaml
id: TC-007
title: Link to spot, then Link there
traces_to: [REQ-020, REQ-110, REQ-400, REQ-410, REQ-420]
needs:
  - A note with 2 pages.
  - 'Spot S on page 1, with free space around it: write a short word, lasso it,
    press "Spot", choose "Create spot".'
steps:
  - On page 2, write a short word — this is L.
  - do: Lasso L, press "Spot" and choose "Link to spot".
    expect: A message says to go to the spot, lasso it, press "Spot" and choose
      "Link there".
  - Close the message and go to page 1.
  - do: Lasso S with its ⊙ and press "Spot".
    expect: No list of operations to choose from shows.
  - Go to page 2.
  - do: Look at L.
    expect: L is marked as a link (underlined), and the underline reaches the
      end of L.
last_result:
  date: 2026-12-21
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-010 — Follow a link

```yaml
id: TC-010
title: Tapping a link opens the spot's page with the spotlight
traces_to: [REQ-500, REQ-510, REQ-520, REQ-600]
needs:
  - A note with 2 pages.
  - 'Spot S on page 1, with free space around it: write a short word, lasso it,
    press "Spot", choose "Create spot".'
  - 'Word L on page 2, linked to S: write a short word, lasso it, press "Spot",
    choose "Link to spot" and close the message; then on page 1, lasso S with
    its ⊙ and press "Spot".'
steps:
  - do: Finger-tap L.
    expect:
      - A "Working…" indicator shows briefly.
      - Page 1 opens.
      - At once, with no extra touch, the screen is dimmed except S, which has
        a thin outline.
  - do: Tap anywhere with the pen.
    expect:
      - The spotlight goes away.
      - No mark is left where the pen tapped.
  - Go back to page 2. Wait about 10 seconds without touching the screen.
  - do: Finger-tap L once, then don't touch the screen.
    expect: Within about a second, with no extra touch, page 1 opens with the spotlight on S.
  - Tap anywhere with the pen to close the spotlight.
last_result:
  date: 2026-12-21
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

### TC-008 — Relinking and the latest started link

```yaml
id: TC-008
title: Only the latest started link is completed; relinking replaces a link
traces_to: [REQ-410, REQ-430]
needs:
  - A note with 3 pages.
  - 'Spot S on page 1, with free space around it: write a short word, lasso it,
    press "Spot", choose "Create spot".'
  - 'Spot T on page 3: write a short word, lasso it, press "Spot", choose
    "Create spot".'
  - 'Word L on page 2, linked to S: write a short word, lasso it, press "Spot",
    choose "Link to spot" and close the message; then on page 1, lasso S with
    its ⊙ and press "Spot". Leave free space below L.'
steps:
  - On page 2, write a short word M below L.
  - Lasso M, press "Spot", choose "Link to spot" and close the message.
  - Lasso L, press "Spot", choose "Link to spot" and close the message.
  - On page 3, lasso T with its ⊙, press "Spot" (choose "Link there" if asked).
  - do: Go to page 2 and look at M.
    expect: M is not underlined.
  - do: Finger-tap L.
    expect: Page 3 opens with the spotlight on T.
  - Dismiss the spotlight. Go to page 2, lasso L, press "Spot", choose
    "Link to spot" and close the message.
  - On page 1, lasso S with its ⊙, press "Spot" (choose "Link there" if asked).
  - do: Go to page 2 and finger-tap L.
    expect: Page 1 opens with the spotlight on S (not T).
  - Dismiss the spotlight.
last_result:
  date: 2026-12-21
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-009 — Linking refused

```yaml
id: TC-009
title: Linking erased ink is refused
traces_to: [REQ-440]
needs:
  - A note with 2 pages.
  - 'Spot S on page 1, with free space around it: write a short word, lasso it,
    press "Spot", choose "Create spot".'
  - 'Word L on page 2, linked to S: write a short word, lasso it, press "Spot",
    choose "Link to spot" and close the message; then on page 1, lasso S with
    its ⊙ and press "Spot".'
  - "Word M on page 2, below L: write a short word. Don't link it."
steps:
  - On page 2, lasso M, press "Spot", choose "Link to spot", close the
    message, then erase M.
  - do: On page 1, lasso S with its ⊙, press "Spot" (choose "Link there" if asked).
    expect:
      - A message says the ink chosen for the link is no longer there.
      - On page 2, L is still a link (tap it to check it opens page 1, then
        dismiss the spotlight).
last_result:
  date: 2026-12-21
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-011 — Links follow the spot

```yaml
id: TC-011
title: After a move, a page insert or a redefine, links go to the spot's current place
traces_to: [REQ-500, REQ-510, REQ-610]
needs:
  - A note with 4 pages.
  - 'Spot S on page 1, with free space around it: write a short word, lasso it,
    press "Spot", choose "Create spot".'
  - 'Spot T on page 3, with free space below it: write a short word, lasso it,
    press "Spot", choose "Create spot".'
  - 'Word L on page 2, linked to S: write a short word, lasso it, press "Spot",
    choose "Link to spot" and close the message; then on page 1, lasso S with
    its ⊙ and press "Spot".'
steps:
  - On page 1, lasso S with its ⊙, cut, go to page 3 and paste it below T.
  - do: Go to page 2 and finger-tap L.
    expect:
      - The indicator shows which page is being looked through, out of how
        many.
      - Page 3 opens with the spotlight on S.
  - Dismiss the spotlight.
  - Insert a new page before page 1 (the note now has 5 pages; S is on page 4).
  - do: Go to page 3 (L's page now) and finger-tap L.
    expect: Page 4 opens with the spotlight on S.
  - Dismiss the spotlight. Write a short word right of S's ⊙, lasso S, its ⊙
    and the new word, press "Spot" (choose "Redefine spot" if asked).
  - do: Go to page 3 and finger-tap L.
    expect: Page 4 opens and the spotlight leaves both S and the new word clear.
  - Dismiss the spotlight.
last_result:
  date: 2026-12-21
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

### TC-013 — Copy-pasted spot

```yaml
id: TC-013
title: A pasted copy is a spot of its own; links keep going to the original
traces_to: [REQ-540, REQ-550]
needs:
  - A note with 5 pages, with free space on page 3 for two words. Page 3 doesn't
    need L on it.
  - 'Spot T on page 4: write a short word, lasso it, press "Spot", choose
    "Create spot".'
steps:
  - On page 3 (L's page), write a short word N. Lasso it, press "Spot", choose
    "Link to spot" and close the message. On page 4, lasso T with its ⊙, press
    "Spot" (choose "Link there" if asked).
  - On page 4, lasso T with its ⊙, copy, go to page 5 and paste. Mark the
    pasted copy with a small dot next to it.
  - do: Go to page 3 and finger-tap N.
    expect: Page 4 opens with the spotlight on T (not the copy on page 5).
  - Dismiss the spotlight. On page 3, write a short word P. Lasso it, press
    "Spot", choose "Link to spot" and close the message.
  - On page 5, lasso the copy with its ⊙, press "Spot" (choose "Link there" if asked).
  - do: Go to page 3 and finger-tap P.
    expect: Page 5 opens with the spotlight on the copy.
  - do: Dismiss it, then finger-tap N.
    expect: Page 4 opens with the spotlight on T.
  - Dismiss the spotlight.
  - do: On page 5, write a short word right of the copy's ⊙. Lasso the copy, its
      ⊙ and the new word, press "Spot" (choose "Redefine spot" if asked).
    expect:
      - The copy's ⊙ moves right of the new word.
      - On page 4, T's ⊙ is still right next to T.
last_result:
  date: 2026-12-21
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
```

### TC-012 — Deleted spot

```yaml
id: TC-012
title: A link to an erased spot says so
traces_to: [REQ-530]
needs:
  - A note with 5 pages.
  - 'Spot T on page 4: write a short word, lasso it, press "Spot", choose
    "Create spot".'
  - "A copy of T on page 5, with free space to its right: on page 4, lasso T
    with its ⊙, copy, go to page 5 and paste. Mark the copy with a small dot
    next to it."
  - 'Word P on page 3, linked to the copy: write a short word, lasso it, press
    "Spot", choose "Link to spot" and close the message; then on page 5, lasso
    the copy with its ⊙ and press "Spot".'
  - "A word added to the copy: on page 5, write a short word right of the copy's
    ⊙, lasso the copy, its ⊙ and the new word (not the dot), press \"Spot\"."
steps:
  - On page 5, erase the copy, its ⊙, the word added to it and the dot.
  - do: Go to page 3 and finger-tap P.
    expect: A message says the spot no longer exists.
  - Close the message.
last_result:
  date: 2026-12-21
  checks:
    - status: pass
      note: null
```

### TC-022 — Copy on the same page

```yaml
id: TC-022
title: Linking to a copy pasted on the same page leaves the original's ⊙ in place
traces_to: [REQ-550]
needs:
  - A note with 5 pages, with page 5 empty and free space on page 3.
steps:
  - On page 5, write a short word U. Lasso it, press "Spot" and choose "Create
    spot".
  - Lasso U with its ⊙, copy, and paste it lower on page 5. Mark the pasted
    copy with a small dot next to it.
  - On page 3, write a short word Q. Lasso it, press "Spot", choose "Link to
    spot" and close the message.
  - do: On page 5, lasso the copy (the one with the dot) with its ⊙, press
      "Spot" (choose "Link there" if asked).
    expect:
      - U still has its ⊙ right next to it.
      - The copy has exactly one ⊙ next to it.
  - do: Go to page 3 and finger-tap Q.
    expect: Page 5 opens with the spotlight on the copy, not on U.
last_result:
  date: 2026-12-21
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-019 — Any content can be a spot

```yaml
id: TC-019
title: Handwriting, a text box and a shape make one spot, and nothing moves
traces_to: [REQ-020, REQ-080, REQ-200, REQ-210, REQ-300, REQ-310, REQ-510]
needs:
  - A note.
steps:
  - Add a page at the end of the note and go to it. In the middle of the
    page, write a short word W. Add a text box X just right of W, and draw a
    straight line G with the shape tool under both.
  - Draw a short tick at the left edge of the page, level with W, to mark
    where W sits.
  - do: Lasso X alone and press "Spot".
    expect:
      - No list of operations to choose from shows.
      - A ⊙ appears just right of X.
  - do: Finger-tap that ⊙.
    expect: The screen dims except X and its ⊙.
  - Tap to dismiss the spotlight.
  - do: Lasso W, X, G and the ⊙ (not the tick) and press "Spot" (choose
      "Redefine spot" if asked).
    expect:
      - The ⊙ now sits right of the whole group, halfway up it.
      - W is still level with the tick; W, X and G haven't moved.
  - do: Finger-tap the ⊙.
    expect: The screen dims except W, X, G and the ⊙.
  - Tap to dismiss the spotlight.
  - do: Lasso only G and the ⊙ and press "Spot" (choose "Redefine spot" if
      asked).
    expect:
      - The ⊙ now sits just right of G.
      - W and X are still where they were.
  - do: Finger-tap the ⊙.
    expect: The screen dims except G and the ⊙; W and X are dimmed.
  - Tap to dismiss the spotlight.
  - do: Lasso W alone and press "Spot".
    expect: A pop-up lists "Create spot" and "Link to spot".
  - Close the pop-up without choosing.
last_result:
  date: 2026-12-21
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
    - status: pass
      note: null
```

### TC-020 — Spotting a link keeps it working

```yaml
id: TC-020
title: Linked handwriting made a spot still goes where it went
traces_to: [REQ-090, REQ-230]
needs:
  - A note with 2 pages. Page 2 is "the page of the previous case".
  - 'Spot G in the middle of page 2, with free space below it: draw a straight
    line with the shape tool, lasso it, press "Spot".'
steps:
  - On the page of the previous case, write a short word N below G. Lasso N,
    press "Spot", choose "Link to spot" and close the message. Lasso G with its
    ⊙, press "Spot" and choose "Link there" if asked.
  - do: Lasso N and press "Spot".
    expect: A pop-up lists "Create spot" and "Link to spot".
  - do: Choose "Create spot".
    expect:
      - A ⊙ appears just right of N.
      - N is still underlined as a link.
  - do: Finger-tap N itself (not its ⊙).
    expect: The screen dims except G and its ⊙.
  - Tap to dismiss the spotlight.
  - Write another short word K below N. With the tablet's own link tool, link
    K to page 1.
  - do: Lasso K, press "Spot" and choose "Create spot".
    expect:
      - A ⊙ appears just right of K.
      - K is still marked as a link.
  - do: Finger-tap K itself.
    expect: The note opens page 1.
last_result:
  date: 2026-12-21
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

## Group 3: Robustness

### TC-003 — The button doesn't trigger what's under it

```yaml
id: TC-003
title: Pressing Spot over a link or a ⊙ doesn't make it react
traces_to: [REQ-060, REQ-070]
needs:
  - A note with 4 pages.
  - 'Spot S on page 4, with free space to its right: write a short word, lasso
    it, press "Spot", choose "Create spot".'
  - 'Word L on page 3, linked to S: write a short word, lasso it, press "Spot",
    choose "Link to spot" and close the message; then on page 4, lasso S with
    its ⊙ and press "Spot". Leave free space above L.'
steps:
  - On page 3, write a short word just above L, so that when it is lassoed the
    lasso toolbar covers L.
  - do: Lasso it and press "Spot" where it covers L.
    expect:
      - The plugin's pop-up shows.
      - No page change and no spotlight.
  - do: Close the pop-up, tapping its controls with the pen.
    expect: No mark is left where the pen tapped.
  - Erase the word.
last_result:
  date: 2026-12-21
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-015 — Survives a restart

```yaml
id: TC-015
title: Spots and links work after a restart
traces_to:
  - REQ-700
needs:
  - A note with 4 pages. This is "the test note".
  - 'Spot S on page 4, with free space to its right: write a short word, lasso
    it, press "Spot", choose "Create spot".'
  - 'Word L on page 3, linked to S: write a short word, lasso it, press "Spot",
    choose "Link to spot" and close the message; then on page 4, lasso S with
    its ⊙ and press "Spot".'
steps:
  - Power the tablet off and on, and open the test note.
  - do: Go to page 3 and finger-tap L.
    expect: Page 4 opens with the spotlight on S.
  - do: Dismiss it and finger-tap S's ⊙.
    expect: The spotlight shows S.
  - Dismiss the spotlight.
last_result:
  date: 2026-12-22
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-016 — Renamed and copied notes

```yaml
id: TC-016
title: Spots and links work in a renamed note and in a copy
traces_to:
  - REQ-710
needs:
  - A note with 4 pages, open on the tablet.
  - 'Spot S on page 4, with free space to its right: write a short word, lasso
    it, press "Spot", choose "Create spot".'
  - 'Word L on page 3, linked to S: write a short word, lasso it, press "Spot",
    choose "Link to spot" and close the message; then on page 4, lasso S with
    its ⊙ and press "Spot".'
steps:
  - Close the note. In the file manager, rename it, then open it.
  - do: As the first thing, go to page 3 and finger-tap L.
    expect: Page 4 opens with the spotlight on S; no "no longer exists" message.
  - Dismiss the spotlight and close the note. In the file manager, rename it
    again. Without opening it, copy it, then open the copy.
  - do: As the first thing, go to page 3 and finger-tap L. The tablet asks which
      note the link should open.
    expect: Any "Working…" goes away within about 3 seconds, and the question can be
      answered.
  - do: Pick the copy and choose to replace the link.
    expect:
      - The page stays the same (replacing a link doesn't open it).
      - The Note app stays open (it doesn't close or restart).
  - do: On page 3, finger-tap L again.
    expect:
      - Page 4 of the copy shows the spotlight on S; no "no longer exists"
        message.
      - The Note app stays open (it doesn't close or restart).
  - Dismiss it. Write a short word right of S's ⊙.
  - do: Lasso S, its ⊙ and the new word, press "Spot" (choose "Redefine spot" if
      asked).
    expect:
      - One ⊙ sits right of the new word.
      - The old ⊙ is gone.
last_result:
  date: 2026-12-22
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

## Covered without a manual case

### TC-014 — Working and Busy feedback

```yaml
id: TC-014
title: The Busy notice shows when Spot is pressed during another operation
traces_to: [REQ-620]
verification:
  methods:
    - {method: test, manual: TC-010}
    - {method: test, automated: ["test/actions/button.test.ts — pressing Spot during another operation shows the Busy notice"]}
  argument: Every operation and link tap takes the one busy guard that TC-010
    shows working on-device ("Working…"); a second press while it is held
    can't be caused by hand (the plugin view takes all touches), so the
    notice itself is shown by the automated test against that guard.
```
