# Anchor Links Plugin — Specification

This document captures the behaviour the plugin is required to provide.
Implementation details belong in the code; this file is the source of truth
for *what* the plugin does, not *how* it does it.

## Overview

The plugin lets a Supernote user make a piece of handwriting an
**anchor**, and turn other content — handwriting, or anything else the
tablet can link — into a **link** to it. Tapping a
link opens the anchor's page and spotlights the anchor, so the user sees
exactly which part of the page the link points to, not just the page.

To make a link, the user lassoes what should become the link
and starts linking, then goes to the anchor, lassoes it and completes
the link there.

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
- **REQ-080**: A selection of handwriting only, with no anchor in it,
  applies "Create anchor".
- **REQ-090**: Any selection with no anchor in it applies "Link to
  anchor"; what the tablet can't link is then refused (REQ-450).
- **REQ-100**: A selection that includes an anchor — its ⚓ marker or
  its own ink — applies "Redefine anchor".
- **REQ-110**: If a link has been started in the same note ("Link to
  anchor") and not yet completed, such a selection also applies "Link
  there".
- **REQ-120**: A selection that includes more than one anchor is
  refused, with a message asking the user to lasso one anchor at a
  time.
- **REQ-130**: A selection that includes an anchor and anything other
  than handwriting (a text box, a picture, a shape) is refused, with a
  message saying an anchor can only be handwriting.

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

**Trigger**: "Redefine anchor" (REQ-100). The user can, for instance,
lasso the ⚓ marker with more ink to grow the anchor, or with only part
of its ink to shrink it.

**Outcome**:
- **REQ-300**: The anchor's ink becomes exactly the lassoed handwriting
  (its ⚓ marker excluded).
- **REQ-310**: Strokes of the old anchor left out of the lasso stay on
  the page as ordinary handwriting.

VINCE: what happens with links that currently pointed to that anchor? My expectation is that they still link there and that when tapped, the new area that's spotlighted is the new one

## Link to an anchor

**Trigger**: "Link to anchor" (REQ-090) on the ink that should become
the link, then, on the anchor's page, "Link there" (REQ-110) on the
anchor.

**Outcome**:
- **REQ-400**: After "Link to anchor", a message tells the user to go to
  the anchor, lasso it and choose "Link there".
- **REQ-410**: "Link there" turns the content lassoed for "Link to
  anchor" into a link to the lassoed anchor, replacing any link it had
  before.
- **REQ-420**: The linked content is marked the way the tablet marks
  its own links (e.g. handwriting is underlined).
- **REQ-430**: "Link there" completes the most recently started link;
  content from an earlier, uncompleted "Link to anchor" stays as it
  was.
- **REQ-440**: If the content lassoed for "Link to anchor" no longer
  exists when "Link there" is chosen, linking is refused with a message
  saying so; the note is left unchanged.
- **REQ-450**: If the tablet can't make the lassoed content a link,
  linking is refused with a message saying so; the note is left
  unchanged.

Vincent:
- if strokes are selected on top of the anchor, 'Link there' simply picks the one anchor that is part of the selection
- if more than one anchor is selected 'Link there' refuses the action
- if not operation 'Link to anchor' was tapped prior to tapping 'Link there', the action is refused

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
  linked to and redefined separately from the original.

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
  note (REQ-110).
- Deleting an anchor or a link by hand (eraser, lasso delete) can't be
  intercepted by the plugin. A deleted anchor's links then show
  REQ-530's message when tapped; a deleted link simply disappears.
