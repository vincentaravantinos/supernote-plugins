# Anchor Links Plugin — Specification

This document captures the behaviour the plugin is required to provide.
Implementation details belong in the code; this file is the source of truth
for *what* the plugin does, not *how* it does it.

## Overview

The plugin lets a Supernote user make a piece of handwriting an
**anchor**, and turn other handwriting into a **link** to it. Tapping a
link opens the anchor's page and spotlights the anchor, so the user sees
exactly which part of the page the link points to, not just the page.

Vince edit: I removed what the plugin is _not_. This only makes sense because the idea of the plugin arised from term definition but this kind of remark is not worth mentioning here. This doc should be self contained. you can remove that sentence once you have read it.

The user
picks a link's target where it lives: lasso the anchor and copy it, then
lasso the ink to link and link it to the copied anchor.

## The Anchor button

**Trigger**: user lassoes something and presses **Anchor** — the
plugin's only button. Which operations apply depends on what is
lassoed.

**Outcome**:
- **REQ-010**: The plugin adds exactly one button to the lasso toolbar,
  **Anchor**, and no other button anywhere.
- **REQ-020**: If exactly one operation applies to the selection,
  pressing Anchor performs it directly, without asking which.
- **REQ-030**: If several operations apply, pressing Anchor shows a
  pop-up listing them.
- **REQ-040**: Choosing an operation in that pop-up performs it.
- **REQ-050**: The pop-up can be closed without choosing, leaving the
  note unchanged.
- **REQ-060**: When an anchor or a link lies under the Anchor button,
  pressing the button doesn't also make that anchor or link react (no
  navigation, no spotlight, no message about it).
- **REQ-070**: Tapping the plugin's pop-ups and messages with the pen
  leaves no ink on the page.
- **REQ-080**: Handwriting that includes no anchor applies "Make
  anchor".
- **REQ-090**: If an anchor has been copied in the same note, such a
  selection also applies "Link to copied anchor".
- **REQ-100**: A selection that includes an anchor — its ⚓ marker or
  its own ink — applies "Copy anchor".
- **REQ-110**: If that selection is anything other than exactly the
  anchor's own ink (with or without its ⚓ marker), it also applies
  "Redefine anchor".
- **REQ-120**: A selection that includes more than one anchor is
  refused, with a message asking the user to lasso one anchor at a
  time.
- **REQ-130**: A selection that includes anything other than
  handwriting (a text box, a picture, a shape) is refused, with a
  message asking the user to lasso handwriting only.

## Make an anchor

**Trigger**: "Make anchor" (REQ-080).

**Outcome**:
- **REQ-200**: The lassoed strokes become a new anchor.
- **REQ-210**: The anchor's ⚓ marker sits immediately to the right of
  the anchor's current ink, vertically centered relative to it — from
  the moment it is made, and after each redefine.
- **REQ-220**: An operation that would leave an anchor's ⚓ marker no
  room before the page's right edge is refused, with a message asking
  the user to move the ink further left; the note is left unchanged.

## Redefine an anchor

**Trigger**: "Redefine anchor" (REQ-110). The user can, for instance,
lasso the ⚓ marker with more ink to grow the anchor, or with only part
of its ink to shrink it.

**Outcome**:
- **REQ-300**: The anchor's ink becomes exactly the lassoed handwriting
  (its ⚓ marker excluded).
- **REQ-310**: Strokes of the old anchor left out of the lasso stay on
  the page as ordinary handwriting.

## Copy an anchor and link to it

**Trigger**: "Copy anchor" (REQ-100), then "Link to copied anchor"
(REQ-090).

**Outcome**:
- **REQ-400**: Copying an anchor shows a brief message confirming it.
VINCE: why so? how do you want to achieve this anyway? Spontaneously I'd have said no need for this.
VINCE EDIT: Ah wait you want to have a dedicated function? Why not just use the native copy paste mechanism?
- **REQ-410**: The copied anchor stays copied, for any number of links,
  until another anchor is copied.
- **REQ-420**: "Link to copied anchor" turns the lassoed handwriting
  into a link to the copied anchor, replacing any link it had before.
- **REQ-430**: The linked ink is underlined.
- **REQ-440**: If the copied anchor no longer exists, linking is
  refused with a message saying so; the note is left unchanged.

Vincent: On second thought I'm thinking it might be better to have a different mechanism for linking to an anchor:
1. the user defines the anchor
2. the user goes wherever he wants to link to it
3. the user lassoes what should become the link and picks 'link to anchor'
4. the user then has to navigate to the page of the anchor he wants to link to
5. then select the anchor he wants to link to
6. the a menu entry appears that says 'link there'

and that's it. I think it's more intuitive.

## Follow a link

**Trigger**: the user finger-taps a link.

**Outcome**:
- **REQ-500**: The note opens the page currently holding the anchor,
  wherever it is in the note.
- **REQ-510**: On arrival, a spotlight appears immediately, with no
  extra touch: the rest of the screen is dimmed and only the anchor's
  current ink is left clear, with a thin outline around it.
- **REQ-520**: Tapping anywhere while the spotlight shows dismisses it;
  that tap doesn't reach the note underneath.
- **REQ-530**: If the anchor no longer exists anywhere in the note, a
  message says so.
- **REQ-540**: If an anchor's ink and ⚓ marker are copied and pasted
  while the original is still in the note, existing links keep going
  to the original.
- **REQ-550**: Such a pasted copy is an anchor of its own: it can be
  copied, linked to and redefined separately from the original.

## Feedback while working

- **REQ-600**: A "Working…" indicator shows for the duration of every
  plugin operation, including following a link.
- **REQ-610**: While an operation goes through the note's pages, the
  indicator says which page it is on, out of how many.
- **REQ-620**: If the user presses Anchor while another operation is
  still running, a brief "Busy — please wait." notice says so and goes
  away on its own.

## Persistence

- **REQ-700** (**Hard requirement**, as for every Supernote plugin):
  anchors and links keep working after the tablet is powered off or
  the app restarts.
- **REQ-710**: In a renamed or copied note, anchors and links work as in
  the original, from the first tap or button press.

## Plugin permissions

- **REQ-800**: Before an operation that needs a permission the plugin
  doesn't have yet, the plugin asks the user for it, rather than
  attempting the operation and letting it fail.
- **REQ-810**: If the user doesn't grant it, the operation is cancelled
  and the plugin stays fully usable.

## Scope

- Anchors belong to one note: a link only goes to an anchor in the same
  note (REQ-090).
- Deleting an anchor or a link by hand (eraser, lasso delete) can't be
  intercepted by the plugin. A deleted anchor's links then show
  REQ-530's message when tapped; a deleted link simply disappears.
