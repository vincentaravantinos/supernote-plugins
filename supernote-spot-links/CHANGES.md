# Changes

## Unreleased

- First version: make handwriting a spot (marked ⊙), link other
  handwriting in the same note to it, and tap a link to open the spot's
  page with a spotlight on it. Tapping a ⊙ spotlights its spot. Spots
  follow their ink when it's cut and pasted, when pages are inserted,
  and when the spot is redefined; a pasted copy becomes a spot of its
  own.
- Tapping a link no longer sometimes opens the page without the
  spotlight when other plugins are installed.
- Shrinking a spot no longer deletes nearby handwriting or leaves a second ⊙.
- Linking to a pasted spot no longer leaves its old ⊙ behind (which then
  blocked redefining it).
- Lassoing a spot as it is, or only its ⊙, now says "Nothing to do here."
- Tapping a link to a moved spot no longer risks losing the link when the
  plugin isn't allowed to write to the note.
- Tapping a link in a renamed or copied note no longer closes the Note
  app. If the tablet takes more than about 3 seconds to open the page, for
  example because it asks which note to use, there is no spotlight.
- A spot can now be any content: handwriting, a link, a text box or a
  shape. Making something a spot no longer moves it or removes its link.
  instead of redefining it or showing a read error. With a link started,
  "Link there" then runs straight away.
- Tapping a link right after a spotlight or a page change opens it at
  once, instead of only after the next touch.
