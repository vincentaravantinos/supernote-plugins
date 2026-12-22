# Supernote Plugin SDK — Reference Supplement

Only what the official docs don't say or get wrong — read those first:
https://docs.supernote.com/en/api-reference/ (the Chinese version, `/zh/`,
is sometimes more complete, e.g. `saveCurrentNote`, `generateNotePng`).
FAQ-style: symptom → rule. Evidence and history live in each project's
`BUGS/`/`DECISIONS.md`. "(community)" = reported on r/Supernote_dev, not
confirmed here.

## 1. Reading and writing elements

- **`getElements(page, notePath)`** — page first; every other
  `PluginFileAPI` call takes `notePath` first.
- **Cost scales with the whole page**, not your selection (seconds on a
  few hundred strokes). Batch writes into one `insertElements`/
  `modifyElements`/`deleteElements` call; for a few elements,
  `getElementNumList` + `getElement` beats `getElements`.
- **Reported success ≠ written.** Re-read and retry before trusting:
  - `modifyElements` can return success without changing the field.
  - A pure-white stroke (`penColor 0xFF`) is silently dropped from an
    insert batch — use `0xFE`.
  - `insertElements`' result can be `null` even when a stroke-link
    insert worked.
  - `deleteElements` can return success without deleting (seen right
    after a `modifyElements` + reload with no save in between): save
    first, then re-read until the element is gone.
  - `batchUpdatePageElements`' delete half does nothing (still reports
    success) — use separate insert/delete calls.
  - (documented, easy to miss) writes silently skip elements whose `uuid`
    isn't in the native cache.
  - Never re-insert just because a re-read looked stale (see 2).
- **Empty page from `getElements` on a tap?** Another plugin may have
  read at the same moment: reads share one host temp file, and a late
  reader gets success with `[]`. Re-read at once (after a page check),
  before a tapped link turns the page.
- **Tagging existing content?** `modifyElements` can set `userData` on
  strokes, text boxes, shapes and links. Batch it (one call for
  non-links, one for links, one reload): one call + reload per element
  can jam the host's queue and send the view to page -1.
- **`modifyElements` moves foreign-scale strokes.** It stores a stroke at
  the page's `maxX`/`maxY` without rescaling its points. Rescale the
  points yourself first (see 3). It also gives modified strokes new
  `numInPage`s (links over them follow); text and shapes keep theirs.
- **`userData` is private to each plugin.** You never see another
  plugin's, and writing yours doesn't break theirs.
- **Read-back is a snapshot.** Lassoed elements (`getLassoElements`) have
  stale position/`numInPage`/`uuid` — re-resolve from `getElements` by
  your own `userData` id.
- **Saving with a lasso open can renumber it.** `saveCurrentNote()` after
  `setLassoBoxState(2)` may commit the lasso as moved: the lassoed
  elements come back under new `numInPage`s, ~1 px off, and the next
  insert reuses the freed numbers. Deleting by numbers read before that
  save hits the wrong elements. Read the lassoed points before closing the
  lasso, re-read the page after the save, match by tag + shape (one common offset of any size: a lasso dragged
  before your button also reports where the ink was), and delete
  only numbers from that read. `PEN_UP`'s `numInPage` is a session counter —
  match by uuid.
- **`uuid` is not an identity.** Every lasso read hands out new uuids,
  even for strokes nobody touched. To recognise a stroke later, use its
  `numInPage` (survives a restart; a pasted copy gets new ones) or your
  own `userData`.
- **Copy-paste keeps `userData`.** A pasted copy carries the same
  `userData` as the original, on the same page too. Never treat "an element
  with my tag is still there" as "my element is still there".
- **`insertElements` doesn't round-trip** a read-back element — a
  delete+reinsert shifts it.
- **Integers only, real minimums.** A non-integer rect coordinate or a GEO
  `penWidth` < 100 → **error 107**, failing the whole batch. `Math.round()`
  everything.
- **Undocumented errors:** 102 — note not stable (mid-reload); 502 — stroke link
  modified in the same call as its own strokes (split: strokes, then
  link); 509/510 — stroke link with empty rect / empty
  `controlTrailNums`; 513 — stroke link over strokes another link already
  covers; 1211 — `modifyElements` on a picture whose path you
  didn't re-resolve.

## 2. The open note is a cached copy

- Writes go to the file; the rendered copy syncs asynchronously.
- **Reading a page back right after inserting on it** (e.g. to get new
  `numInPage`s) needs `reloadFile()` first. Otherwise, on recent firmware,
  don't call it by default — test without it.
- **Reading the current page right after writing to it can return an
  empty page — with success — even after `reloadFile()`** (the host is
  still reloading; `reloadFile()` returns early). Re-read, a few hundred
  ms apart (an `await` loop, not a timer — see 6), until what you wrote
  is there.
- `reloadFile()` **can hang forever** — race it against a timeout (clear
  the timer) and treat a timeout as a failure. It only refreshes the
  **displayed** page, and it **discards unsaved user strokes**.
- Need `saveCurrentNote()`? Call it *before* your write; right after one
  it can flush the stale copy over it. Two exceptions, both seen
  on-device: between a delete and an insert on the same page (or the
  insert lands nothing), and after inserting stroke links on a page other
  than the one shown (or they stay invisible until the note is reopened).
- Inserted on another page and want it visible? Navigate there (see 6),
  then `reloadFile()`. Never `getElements` that page while the navigation
  is still in flight — it can return the source page.

## 3. Coordinates (`sn-plugin-lib` ≤ 0.1.65)

Above 0.1.65 every API uses Android pixels and `PointUtils`/`maxX`/`maxY`
are compatibility-only — this section then no longer applies (but see 9).

- **EMR axes are swapped vs. screen:** screen-x = `W−1 − emrY·(W−1)/maxY`,
  screen-y = `emrX·(H−1)/maxX`. "Right on screen" changes EMR-Y
  (inversely); a bbox's screen-left comes from `maxY`, its top from
  `minX`.
- **Each stroke carries its own EMR scale** (`maxX`/`maxY`), not always
  the page's (e.g. `20967×15725` on a `15819×11864` page — drawn
  correctly). Convert points to page scale **once**
  (`point × pageMax / strokeMax`, page max from
  `PointUtils.getRealMaxX/Y(pageSize)`), then use only the page scale.
  Same rescaling when re-inserting a copied stroke.
- EMR deltas: convert both endpoints, then subtract — never convert a
  bare delta.
- **Screen px only:** `lassoElements` rects (else error 107), GEO
  `points`. Don't trust `PointUtils.emrPoint2Android`'s per-model table.
  (community) `insertFiveStar` takes px but reads back as EMR.
- **React Native layout is in dp, not px:** divide px by
  `PixelRatio.get()` (1.4125 on an A5X) for anything aligned to note
  content.

## 4. Element types

- **Pictures:** read-back `picturePath` is an opaque cache path — re-point
  it to your own file before `modifyElements` (error 1211). Can't resize
  via modify (delete + reinsert); any committed move shrinks it to ~14px.
- **Stroke links** (`category 1`): rect is recomputed from
  `controlTrailNums` (the **new** `numInPage`s after re-insert) — widen
  it by adding a small extra stroke to them. Pass a non-zero placeholder
  rect anyway. **Text links** (`category 0`) honour the rect; build them
  with `createElement(LINK)` + `insertElements` (fields under `el.link`,
  set `el.pageNum`, `reloadFile()` after).
- **Insert stroke links one per call.** One bad link in a batch fails the
  whole batch with 502 — the good ones too.
- **Error 502 on a stroke link whose strokes exist?** Check they're on the
  page: a link over strokes lying entirely outside the page is refused.
- **One link per stroke.** A stroke link can't cover strokes another link
  covers (error 513). Replacing a link? Delete the old one, `saveCurrentNote()`,
  re-read to check it's gone, then insert the new one.
- **Geometry:** `GEO_polygon` is outline-only and is hit by a lasso over
  its whole bbox — use a `STROKE` for anything that mustn't block lassoing
  nearby content. No dashed pens; `penType 0` rejected; `penWidth` ≈
  100/px.
- **Render order is fixed:** strokes and geometry always above text boxes.
- `getElements` returns STROKE, TEXT, GEO; LINK/PICTURE unconfirmed.
- `insertNotePage` template: use `getNoteSystemTemplates()`' bare `name`
  (it returns a plain array); `vUri` and `getNotePageTemplate` names fail
  (error 802). The view doesn't move to the new page.

## 5. Lasso pipeline

- **Always release the lasso before returning:** `setLassoBoxState(2)`
  right after reading, or after mutating — the docs don't say it's
  mandatory. Leaving it open desyncs the
  host (later writes "succeed" doing nothing) and breaks native taps on
  the selected elements (e.g. link navigation).
- `generateLassoPreview(path)` *before* releasing — afterwards it gives
  nothing. Use the returned `imagePath`, not your input path.
- `lassoElements(rect)` selects strokes fully inside *ink width
  included* — pad ~15–20 px past the points — but a text box the rect
  merely touches. Selects nothing? It returns `result: false` and the
  previous lasso stays active. Check `getLassoElements` is exactly what
  you meant before `deleteLassoElements` (empty → error 904) or
  `generateLassoPreview` (it captures the active selection, no more).
- A stroke you just inserted can carry a host box wider than its ink
  (~35 px, survives save + reload) and then escape a lasso drawn around
  its points. Check the selection; don't retry hoping it clears.
- On Manta, `deleteLassoElements` can report success without deleting.
- **A lasso of linked handwriting also returns its link** (type 600)
  next to the strokes. Checking "strokes only"? Skip link elements first.
- **Only the lasso pipeline is undoable**, and it isn't gated by file
  permissions (see 8). `PluginFileAPI` writes are never in undo.
- `recognizeElements(elements, pageSize)` → plain text, ~2.4 s per word.
- **Landscape (split) mode:** avoid the lasso pipeline (can hang). Only a
  half page is shown, `getPageSize` stays portrait, EMR converters throw.
  `NativePluginManager.getOrientation()` (undocumented): 0/2 portrait,
  1/3 landscape.

## 6. Events, taps and navigation

- `PEN_UP` fires after drawing, not on moves. The motion listener fires
  for finger and pen alike, but only the pen moves elements — check
  `toolType` before treating a drag as a move.
- **`getElements` during a page turn crashes the note app.**
  `getCurrentPageNum()` doesn't guard it. Only read on a single-finger
  tap: DOWN→UP under ~80 px and no `pointerCount > 1` during MOVE.
- One tap can fire both a plugin button and your motion listener — the
  listener gets taps on the sidebar, toolbar and menus too. Ignoring
  them? Wait ~250 ms after the lift (`await` loop, no timer) and drop
  the tap if your button fired meanwhile (it follows within ~150 ms).
  Read the current page *before* that wait: a tapped stroke-link moves
  the host to its page ~240 ms after the lift.
- `canHandwrite()` reads false while some host menus are open, but not
  reliably while the sidebar's plugin list is — don't rely on it alone.
  Ask it at finger-down: by the lift the menu may have closed.
- **Wait for page arrival** by polling `getCurrentPageNum()` in an
  `await` loop (no timer). A stroke-link tap either navigates at once or
  never — don't wait long.
- **Exception: a link whose `destPath` isn't the open note's** (the note
  was renamed or copied after the link was made). The host looks the note
  up first (seconds), and for a copy asks the user which note to use; then
  it rewrites the link's path on the page shown and jumps. Don't jump,
  write or reload until it has jumped: if another page is showing by then,
  the Note app crashes. Wait ~3 s, else do nothing: a view of
  yours open meanwhile covers the question.
- **A stroke-link tap sometimes never navigates**, even with the link in
  place and the tap inside it, until the note is reopened. Need the jump?
  When the page doesn't change, close your view and `jumpToPage` yourself.
- `jumpToPage(page)` navigates from your own UI — close your view first.
- **JS timers and `requestAnimationFrame` don't fire while idle** — they
  flush late on the next input. Don't debounce with timers; bound any
  wait with a real timeout.
- If native UI takes the foreground, JS can freeze with no log at all —
  judge by on-device effects.

## 7. Your plugin view

- It's the only non-blocking UI (native dialogs block). It handles
  touch normally and renders translucency fine.
- `showPluginView()`/`closePluginView()` resolving means dispatched, not
  done (and they return a plain boolean). **Never close and reopen**
  quickly — the reopen can end up invisible with drawing stuck disabled.
  Switch states inside one open view.
- After a state change, `showPluginView()` doesn't guarantee a repaint —
  let real async work separate the state update from the show.
- `alert()` does nothing while your view is open.
  `showRattaDialog(tip, left, right, …)` → right `true`, left `false`.
- Lasso-toolbar button labels are fixed once the toolbar is shown.
- **Show part of any page:** `generateNotePng` (`times: 1` = screen
  resolution, ~1 s/page), then a positioned `<Image>` in an
  `overflow: 'hidden'` view — no cropped file needed.

## 8. Permissions

- `getElements` without `FILE:READ` doesn't error — it returns an empty
  result. The lasso pipeline needs no file permission; nor does
  `getPageDisplaySize` (deprecated, but still the one for ≤ 0.1.65).
- (community) An undeclared permission can kill the process rather than
  throw — declare everything you request.
- `requestPermission`'s `desc` only appears in the "go to Settings"
  prompt after a denial; the first dialog's title is generic and doesn't
  name your plugin.
- Revoked in Settings? The dialog only routes there and resolves `0`
  before the user acts — cancel the operation, don't claim a denial.
  Check `hasPermission` live (~2 ms) rather than caching.
- (community) `INTERNET` gates every socket, native ones included.

## 9. Versions and build

- **Upgrading past 0.1.65** switches every API to pixels — remove all
  `PointUtils` conversions and re-derive EMR-tuned thresholds relative to
  page size. (community) `PEN_UP` points stayed EMR on 0.2.x while
  `getElements` returned px — stay on 0.1.65 if you compare the two.
- Reinstall from Settings by picking the new file ("Add Plugin") — a
  passive reinstall can rerun the old copy in `MyStyle/Plugins/`.
- Native-module changes need `com.ratta.supernote.pluginhost`
  force-stopped. `adb logcat -P ""` disables chatty-line dropping.

## Pen taps on your plugin view leave ink on the page

On recent firmware the host blocks the pen under your view when you call
`showPluginView()`, then lifts the block again once it detects your
view's content — the view stays open and touch still goes to it, but a
pen tap also lands as ink on the page. Call `showPluginView()` again once
the pop-up is laid out (its root view's `onLayout`, plus a re-send ~300 ms
later), and only while that pop-up is still showing — a late call after
it closed reopens an empty view. A lasso-started flow is unaffected (the
lasso, not the pen, owns the page).
