# Spot Links Plugin — Specification

This document captures the behaviour the plugin is required to provide.
Implementation details belong in the code; this file is the source of truth
for *what* the plugin does, not *how* it does it.

## Overview

The plugin lets a Supernote user make any content on a page —
handwriting, a link, a text box or a shape — a **spot**,
and turn handwriting into a **link** to it. Tapping a link opens the spot's page and spotlights the spot, so the user sees
exactly which part of the page the link points to, not just the page.

To make a link, the user lassoes what should become the link
and starts linking, then goes to the spot, lassoes it and completes
the link there.

Tapping a spot's ⊙ marker spotlights that spot too, so the user can
check what it covers.

## The Spot button

**Trigger**: user lassoes something and presses **Spot** — the
plugin's only button. Which operations apply depends on what is
lassoed.

**Outcome**:
- **REQ-999**: Trial, must be reported.
- **REQ-010**: The plugin adds exactly one button to the lasso toolbar,
  **Spot**, and no other button anywhere.
- **REQ-020**: If exactly one operation applies to the selection,
  pressing Spot performs it directly, without asking which.
- **REQ-030**: If several operations apply, pressing Spot shows a
  pop-up listing them.
- **REQ-040**: Choosing an operation in that pop-up performs it.
- **REQ-050**: The pop-up can be closed without choosing, leaving the
  note unchanged.
- **REQ-060**: When a spot or a link lies under the Spot button,
  pressing the button doesn't also make that spot or link react (no
  navigation, no spotlight, no message about it).
- **REQ-070**: Tapping the plugin's pop-ups and messages with the pen
  leaves no ink on the page.
- **REQ-080**: Any selection with no spot in it applies "Create
  spot".
- **REQ-090**: A selection of handwriting only (linked or not), with
  no spot in it, applies "Link to spot".
- **REQ-100**: A selection that includes a spot — its ⊙ marker or
  its own content — applies "Redefine spot", unless, ⊙ marker aside, it
  is empty or exactly the spot's current content.
- **REQ-110**: If a link has been started in the same note ("Link to
  spot") and not yet completed, a selection that includes a spot
  applies "Link there".
- **REQ-120**: A selection that includes more than one spot is
  refused, with a message asking the user to lasso one spot at a
  time.
- **REQ-140**: Pressing Spot on a selection that no operation applies
  to shows a message saying there is nothing to do.

## Create a spot

**Trigger**: "Create spot" (REQ-080).

**Outcome**:
- **REQ-200**: The lassoed content becomes a new spot.
- **REQ-210**: The spot's ⊙ marker sits immediately to the right of
  the spot's current content, vertically centered relative to it —
  from the moment it is made, and after each redefine.
- **REQ-220**: An operation that would leave a spot's ⊙ marker no
  room before the page's right edge is refused, with a message asking
  the user to move the content further left; the note is left
  unchanged.
- **REQ-230**: Content that becomes part of a spot, when the spot is
  created or redefined, looks and works as before: a link in it still
  goes where it went.

## Redefine a spot

**Trigger**: "Redefine spot" (REQ-100). The user can, for instance,
lasso the ⊙ marker with more content to grow the spot, or with only
part of its content to shrink it.

**Outcome**:
- **REQ-300**: The spot's content becomes exactly the lassoed content
  (its ⊙ marker excluded).
- **REQ-310**: Content of the old spot left out of the lasso stays on
  the page as it was, no longer part of the spot.

## Link to a spot

**Trigger**: "Link to spot" (REQ-090) on the handwriting that should become
the link, then, on the spot's page, "Link there" (REQ-110) on the
spot.

**Outcome**:
- **REQ-400**: After "Link to spot", a message tells the user to go to
  the spot, lasso it and choose "Link there".
- **REQ-410**: "Link there" turns the content lassoed for "Link to
  spot" into a link to the lassoed spot, replacing any link it had
  before.
- **REQ-420**: The linked content is marked the way the tablet marks
  its own links (e.g. handwriting is underlined).
- **REQ-430**: "Link there" completes the most recently started link;
  content from an earlier, uncompleted "Link to spot" stays as it
  was.
- **REQ-440**: If the content lassoed for "Link to spot" no longer
  exists when "Link there" is chosen, linking is refused with a message
  saying so; the note is left unchanged.

## Follow a link or show a spot

**Trigger**: the user finger-taps a link, or a spot's ⊙ marker.

**Outcome**:
- **REQ-500**: The note opens the page currently holding the spot,
  wherever it is in the note.
- **REQ-510**: On arrival, a spotlight appears immediately, with no
  extra touch: the rest of the screen is dimmed and only the spot's
  current content is left clear, with a thin outline around it.
- **REQ-520**: Tapping anywhere while the spotlight shows dismisses it;
  that tap doesn't reach the note underneath.
- **REQ-530**: If the spot no longer exists anywhere in the note, a
  message says so.
- **REQ-540**: If a spot's content and ⊙ marker are copied and pasted
  while the original is still in the note, existing links keep going
  to the original.
- **REQ-550**: Such a pasted copy is a spot of its own: it can be
  linked to and redefined separately from the original.

## Feedback while working

- **REQ-600**: A "Working…" indicator shows for the duration of every
  plugin operation, including following a link.
- **REQ-610**: While an operation goes through the note's pages, the
  indicator says which page it is on, out of how many.
- **REQ-620**: If the user presses Spot while another operation is
  still running, a brief "Busy — please wait." notice says so and goes
  away on its own.

## Persistence

- **REQ-700** (**Hard requirement**, as for every Supernote plugin):
  spots and links keep working after the tablet is powered off or
  the app restarts.
- **REQ-710**: In a renamed or copied note, spots and links work as in
  the original, from the first tap or button press, except that no
  spotlight is required when the tablet takes more than 3 seconds to
  open a link's page.

## Plugin permissions

- **REQ-800**: Before an operation that needs a permission the plugin
  doesn't have yet, the plugin asks the user for it, rather than
  attempting the operation and letting it fail.
- **REQ-810**: If the user doesn't grant it, the operation is cancelled
  and the plugin stays fully usable.

## Scope

- Spots belong to one note: a link only goes to a spot in the same
  note (REQ-110).
- Deleting a spot or a link by hand (eraser, lasso delete) can't be
  intercepted by the plugin. A deleted spot's links then show
  REQ-530's message when tapped; a deleted link simply disappears.
