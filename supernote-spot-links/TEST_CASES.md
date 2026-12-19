# Test Cases

Outlines (Feature step 4). Each becomes a manual case or a
`verification` entry once the design is decided (Feature step 7).

---

```yaml
id: TC-001
title: The plugin's only button, and what it offers
traces_to: [REQ-010, REQ-020, REQ-030, REQ-040, REQ-050, REQ-080, REQ-090, REQ-100, REQ-110]
outline: |
  On a page with plain handwriting and one anchor: lasso the handwriting,
  then the anchor, with and without a started link. Observe the lasso
  toolbar has one plugin button, which operations are offered for each
  selection, that a single one runs directly, that several show a pop-up,
  that choosing runs it and that closing changes nothing.
  Flag: REQ-080..110 are one decision (what a selection offers) reached by
  several selections — candidate for automated tests plus one manual pass.
```

```yaml
id: TC-002
title: Refused selections
traces_to: [REQ-120, REQ-130]
outline: |
  Lasso two anchors; lasso an anchor with a text box. Observe each is
  refused with its message and the note is unchanged.
```

```yaml
id: TC-003
title: Button and pop-ups don't disturb the page
traces_to: [REQ-060, REQ-070]
outline: |
  With a link and an anchor under the Anchor button, press it: nothing
  else reacts. Tap every pop-up and message control with the pen: no ink
  is left on the page.
```

```yaml
id: TC-004
title: Create an anchor
traces_to: [REQ-200, REQ-210]
outline: |
  Lasso handwriting, create an anchor. Observe the ⊙ marker right of the
  ink, vertically centered, and that the ink now behaves as an anchor
  (offers Redefine when lassoed).
```

```yaml
id: TC-005
title: No room for the marker
traces_to: [REQ-220]
outline: |
  Create an anchor from ink touching the right page edge. Observe the
  refusal message and the unchanged note. Same for a redefine that would
  push the ink to the edge.
```

```yaml
id: TC-006
title: Redefine an anchor (grow and shrink)
traces_to: [REQ-210, REQ-300, REQ-310]
outline: |
  Lasso an anchor with extra ink, redefine: the ⊙ moves next to the new
  ink. Then lasso only part of it, redefine: the left-out strokes stay on
  the page as plain handwriting (they create an anchor when lassoed alone).
```

```yaml
id: TC-007
title: Link to an anchor
traces_to: [REQ-400, REQ-410, REQ-420]
outline: |
  On page 2, lasso handwriting, "Link to anchor": the guidance message
  shows. Go to the anchor on page 1, lasso it, "Link there". Observe the
  page-2 ink is marked as a link, and tapping it opens page 1.
```

```yaml
id: TC-008
title: Relinking and the latest started link
traces_to: [REQ-410, REQ-430]
outline: |
  Start a link on ink A, then on ink B, then "Link there" on an anchor:
  B is linked, A stays plain. Then relink B to another anchor: tapping B
  goes to the new anchor only.
```

```yaml
id: TC-009
title: Linking refused
traces_to: [REQ-440, REQ-450]
outline: |
  Start a link, erase the ink, then "Link there": refused with a message.
  Start a link on something the tablet can't link (e.g. a picture):
  refused with a message. Note unchanged in both.
```

```yaml
id: TC-010
title: Follow a link, with spotlight
traces_to: [REQ-500, REQ-510, REQ-520]
outline: |
  Tap a link: the anchor's page opens with the spotlight on the anchor's
  ink at once; a tap dismisses it and leaves no ink.
```

```yaml
id: TC-011
title: Links follow the anchor
traces_to: [REQ-500, REQ-510]
outline: |
  Cut and paste the anchor (ink and ⊙) to another page; insert a page
  before it; redefine it. After each, tap the link: the anchor's current
  page opens and the spotlight shows its current ink.
  Flag: same observation as TC-010 reached through several causes; keep
  them in one case.
```

```yaml
id: TC-012
title: Deleted anchor
traces_to: [REQ-530]
outline: |
  Erase an anchor with its ⊙, tap its link: a message says the anchor no
  longer exists.
```

```yaml
id: TC-013
title: Copy-pasted anchor
traces_to: [REQ-540, REQ-550]
outline: |
  Copy-paste an anchor (ink and ⊙) with the tablet's own copy/paste. Tap
  an old link: it goes to the original. Link something to the copy and
  redefine the copy: each acts on the copy only.
```

```yaml
id: TC-014
title: Working and Busy feedback
traces_to: [REQ-600, REQ-610, REQ-620]
outline: |
  Observe "Working…" during operations and a link tap, with a page count
  when the note is scanned. The Busy notice likely can't be reached by
  hand (the plugin view takes all touches) — candidate for an automated
  test, as in symbol-definition.
```

```yaml
id: TC-015
title: Survives a restart
traces_to: [REQ-700]
outline: |
  With anchors and links in a note, power the tablet off and on. Tap a
  link, redefine an anchor, link to it: all work.
```

```yaml
id: TC-016
title: Renamed and copied notes
traces_to: [REQ-710]
outline: |
  Rename the note, then copy it, in the file manager. In each, first tap
  a link, then use the Anchor button: links and anchors work, no
  "anchor no longer exists" message.
```

```yaml
id: TC-017
title: Permissions
traces_to: [REQ-800, REQ-810]
outline: |
  With the plugin's permission revoked, run an operation: the plugin asks
  for it. Decline: the operation is cancelled and the plugin still works.
```

```yaml
id: TC-018
title: Tap the ⊙ to see the anchor
traces_to: [REQ-510, REQ-520]
outline: |
  Finger-tap an anchor's ⊙ marker: the spotlight shows that anchor's ink
  on the same page at once; a tap dismisses it and leaves no ink. On a
  pasted copy's ⊙, the copy's ink is the one shown.
```
