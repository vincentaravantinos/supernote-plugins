# Supernote Plugin SDK — Reference Supplement

A complement to the official plugin-SDK docs (https://docs.supernote.com/en),
covering behavior they don't document or leave ambiguous. FAQ-style,
prescriptive: what to do, what to avoid, what a symptom means. No trace
history, no observation dates, no "we observed" narrative — that belongs in
`BUGS/`/`DECISIONS.md`, not here.

---

## Picture elements

- Reading a picture back via `getElements`/`getLassoElements`? Its
  `picture.picturePath` is rewritten to an opaque SDK cache path — don't
  treat it as a readable file.
- Calling `modifyElements` on a picture? Re-resolve `picture.picturePath`
  to a path you control first (e.g. via `PluginManager.getPluginDirPath()`),
  or it fails with **error 1211**.
- Need to resize a picture? `modifyElements` can't — delete and re-insert
  instead. Any committed *move* (including autosave) also shrinks a
  picture to ~14×14px regardless of original size — position survives,
  size doesn't.
- The device-side picture cache directory is never cleaned up — nothing
  a plugin can do about it.

---

## Lassoed elements are a stale snapshot

Using an element from `getLassoElements` to write or correlate later?
Don't — its position, `numInPage`, and `uuid` can all be stale (a
`modifyElements` targeting it silently fails to persist while still
reporting success). Resolve fresh from `getElements` instead, matched by
your own `userData` id, after `saveCurrentNote`.

---

## Always dismiss the lasso before returning

`setLassoBoxState(state)`: `0` show, `1` hide menu (keep selection), `2`
commit + release.

- Mutating the selection? Mutate, then `setLassoBoxState(2)`.
- Only reading? Close (`2`) right after reading, before any mutation.
- Skipping this desyncs the host's element list from the note —
  silently: further mutations report `success: true` while doing
  nothing, until the note app restarts.
- This also breaks native's own subsequent tap-driven behavior on
  elements left inside the open lasso — e.g. a stroke Link's own
  tap-to-navigate can silently stop firing, even though nothing about
  the link itself changed. Confirmed via a live A/B test: leaving a
  lasso open right after creating a Link consistently broke native's
  tap-navigation on it; removing the lasso call fixed it every time.
  Don't leave a lasso open "on purpose" for UI convenience (e.g. to
  pre-select a just-inserted element) — an earlier version of this
  entry claimed that was safe as long as it was the operation's last
  action; it isn't. Always commit/release (`2`) before returning.
- `setLassoBoxState(2)` doesn't replace `reloadFile()` after an insert.
- On Manta (and at least one other device): `deleteLassoElements` can
  report success without actually persisting — verify deletions stuck
  (re-read the page) on affected devices.

---

## The open note renders a cached copy — surface writes with `reloadFile`

`insertElements`/`deleteElements` write the real file; sync to the
rendered cache is async and may not have landed when the call returns.

- Reading right after a write? `getElements`/`getElementNumList` can
  return stale data indefinitely — call `reloadFile()` first.
- Guarding `reloadFile()` with a timeout? Clear the timer once it
  resolves. Don't trust either outcome: even a reload that resolves with
  success can leave the next read on the pre-write snapshot. Verifying a write? Retry the
  read (reload + read, a few times) before concluding it didn't land —
  never re-insert on that basis.
- About to call `saveCurrentNote`? Not right after a write — it can
  flush the stale cache back over the real file, discarding your write.
  Call it *before* the write if you need to flush user strokes.
- `modifyElements` failing with **error 102**? The note isn't in a
  stable state (mid-reload/crash/hang) — require a stable, loaded note
  first.
- Don't assume you need `reloadFile()` just because an older build did —
  test without it first. On recent firmware, a write's already visible
  to the very next read/render in cases that used to need an explicit
  reload; calling it anyway just adds a hang risk (see next section) for
  no benefit. The one case that still needs it: reading a page back
  immediately after inserting on it, in the same operation (e.g.
  resolving `numInPage` for elements you just inserted).

---

## `getElements` argument order is reversed

`PluginFileAPI.getElements(page, notePath)` — page first. Every other
`PluginFileAPI` call taking both (`insertElements`, `modifyElements`,
`deleteElements`, `getElement`, `getPageSize`, `getElementNumList`,
`getElementCounts`) takes `notePath` first. TypeScript catches the type
mismatch, but it's easy to get backwards.

---

## Stroke links (`Link.category = 1`)

- Recreating one? `controlTrailNums` must be the **new** `numInPage`
  values of the re-inserted member strokes (unordered set).
- Empty `controlTrailNums` → **error 510**.
- Empty/zero rect → **error 509** — pass a non-zero placeholder
  regardless: `category = 1` ignores your rect and recomputes it from
  `controlTrailNums`'s bounding box, so you cannot widen the clickable
  area from the plugin directly through the rect/width fields — but you
  *can* widen the recomputed box by including an extra covered stroke
  positioned further out (confirmed working: a small dot stroke, its
  `numInPage` added to `controlTrailNums`, extends the rendered
  underline to include it).
- Text links (`category = 0`) *do* honor the passed rect.

---

## A pure-white stroke is silently dropped from `insertElements`

`insertElements` reports `success: true` for the whole batch even when
one stroke in it never actually persists — confirmed for a stroke with
`penColor` set to pure white (`0xFF`): present in the batch you sent,
absent on the very next `getElements` read, no error anywhere. The
lightest color confirmed to actually survive is `0xFE`. If a stroke you
just inserted seems to have vanished, check whether it's pure white
before suspecting anything else.

---

## EMR X/Y axes are swapped relative to screen X/Y — easy to get backwards

Already covered by the screen↔EMR conversion formulas elsewhere in this
doc, but worth calling out on its own: "move right on screen" is a
change to `emrY` (inversely), not `emrX`, and "move down on screen" is
a change to `emrX` (directly) — not the axis you'd naively reach for.
Confirmed getting this backwards firsthand: two consecutive attempts at
"shift a point rightward" moved it downward instead, because `emrX` was
adjusted instead of `emrY`.

Community-reported (r/Supernote_dev, not independently confirmed
here): `insertFiveStar` takes plain **pixel** coordinates for its
points, despite `FiveStar.points` reading back in EMR space on a later
`getElements` — an asymmetry between what you write and what you read
back for this specific element kind, easy to miss if you assume every
element's points are EMR-space both ways.

---

## Text links can be built via raw `insertElements`

Don't need `insertTextLink`? A raw `Link` element (`category = 0`) via
`createElement(LINK)` + `insertElements` works fine, cross-page too.

- Fields live nested under `el.link` (matching `el.textBox`/
  `el.geometry`), not flat. Set `el.pageNum` for the page.
- Link looks broken/invisible after insert? You forgot `reloadFile()` —
  the stale cached render can persist a long time.
- Need a `template` for `insertNotePage`? Use
  `getNoteSystemTemplates()`'s bare `name` field — its `vUri` fails
  (**error 802**), and `getNotePageTemplate`'s device-specific `name`
  fails the same way.
- `insertNotePage` doesn't move the current view to the new page.
  `getNoteSystemTemplates()` resolves directly to an array, not the
  usual `{success, result}` shape.

---

## Geometry elements

- `GEO_polygon` renders an outline only — stack rings for a filled look.
- Only solid pens exist (10 fineliner, 1 pressure, 11 marker, 14
  calligraphy) — fake dashed/dotted with short segments. `penType 0` is
  rejected.
- `penWidth` ≈ 100 units/screen-px. `penColor` only accepts specific
  palette values (e.g. `0x00` black, `0x9D`/`0xC9` grays, `0xFE` white).
- `points` are Android screen coordinates, not EMR.

---

## Lasso hit-testing differs by element type

Want something to visually cover an area without blocking the user
from lassoing real content near or under it? Use `STROKE`, not
`GEO_polygon`. A `GEO_polygon`'s entire bounding box counts as "hit" by
a lasso, even where nothing is actually painted — a lasso drawn
anywhere inside a `GEO_polygon` rectangle sweeps in the whole shape,
not just the parts touching its visible outline. A `STROKE` (including
a synthesized closed-path "rectangle" built from stroke points) is
hit-tested by its actually-rendered ink instead — background-colored
ink becomes both invisible and fully unselectable by lasso, while real
content nearby stays independently selectable.

---

## Render order is fixed by element type

Strokes and geometry always draw above text boxes, regardless of
insertion order or `layerNum`. You cannot put a text box on top of a
geometry fill.

---

## Plugin event listeners (`PluginManager`)

- Need "user drew something"? `registerEventListener(PEN_UP, ...)` —
  fires after drawing completes, not on an element *move*.
- Need raw touch (including drags/selection-moves)?
  `registerMotionListener` — `action` 0=DOWN/1=UP/2=MOVE/3=CANCEL,
  `toolType` 1=finger/2=pen. Fires on every touch, no element identity —
  correlate position to your own element rects yourself.
- `registerType`: 0 = always first, 1 = normal, 2 = always last (ordering
  across plugins registering the same event).

---

## A finger drag over an element fires the same DOWN/UP as a real move — but doesn't move anything

`registerMotionListener` reports the identical DOWN/UP sequence whether
the touch was a finger or the pencil. Only the pencil actually
relocates a page element on-device — a finger touch is reserved for
panning/scrolling and doesn't move anything, even when it passes right
over an element and travels far enough to look like a drag. If your
handler reacts generically ("did this move past a tap threshold?")
without checking `toolType`, a finger drag still triggers your full
reaction — you just end up re-reading the element at its unchanged
position and redrawing it right back to itself. Check `toolType` before
reacting to anything meant to track a real element move.

---

## Toolbar button labels are fixed for the open toolbar

Want a lasso-toolbar button's label to reflect the current selection?
You can't — labels are snapshotted when the toolbar renders, no
selection/open event exists to hook, and re-registering only affects the
*next* open. Plan for a fixed label. 3+ lasso buttons and sidebar
buttons both work fine and fire independently; sidebar buttons aren't
selection-gated.

---

## JS timers and `requestAnimationFrame` don't fire while idle

`setTimeout`/`setInterval`/`requestAnimationFrame` only run when
something else pumps the JS runtime (a native event, an in-flight
`await` resolving). Idle plugin → they don't fire, possibly for a very
long time, then flush late on the next input.

- Want to debounce "N ms after the last touch"? Don't use a timer —
  trigger from the input event directly with your own guard/flag.
- Waiting on `rAF` (e.g. a double-rAF "wait for paint" pattern) across a
  point the user could go idle? Bound it with a real timeout. An
  indefinitely-stalled wait can resume much later, concurrently with
  whatever a second operation has since started.

---

## Non-blocking UI: only your own plugin view

Native dialogs (`showRattaDialog`, `showErrorTipDialog`, `alert`) are
blocking modals — can't show progress during an operation. The only
non-blocking surface is your own view (`showPluginView`/
`closePluginView`).

- Translucent backgrounds alpha-blend correctly — trust
  `rgba(...)`/opacity, it's not an e-ink limitation.
- `alert()` silently no-ops while `showPluginView` is active — close
  your view first, or use `showRattaDialog` instead.
- Your view is fully interactive — normal RN touch/`onPress` handling
  works as expected.

---

## `showPluginView()`/`closePluginView()` resolving does not mean the native side has settled

Transitioning your view between UI states (e.g. busy → result message)?
Update state in place on one open `showPluginView()` session — don't
close and immediately reopen.

- Close-then-reopen races: both calls' promises resolve once dispatched,
  not once the native attach/detach (cross-process — pauses/resumes the
  host's event dispatching, toggles its drawing-disable area) has
  actually finished. A reopen can overlap a still-in-progress close and
  end up attached but never visible/tappable — with the host's
  drawing-disable left stuck on indefinitely, nothing left to release it.
- Treat a resolved promise from either call as no synchronization
  guarantee at all.
- Unavoidable close-then-reopen? Verify on-device under fast back-to-back
  repetition specifically — the failure only shows with little time
  between the two calls.

---

## `showPluginView()`'s return doesn't guarantee a visible refresh

Calling `showPluginView()` right after a state update that changes what
it renders? `{success: true}` isn't proof the user can see it — React's
render may not have committed before the reveal, and nothing forces a
second paint.

- Fix: restructure so real async work (however small) naturally
  separates the state update from `showPluginView()` — this alone
  resolved every real call site tested.
- Don't reach for a double-`requestAnimationFrame` wait as the fix — it
  can hang indefinitely if the plugin goes idle before it resolves (see
  *JS timers* above). If you must wait, bound it with a real timeout.

---

## Performance: element I/O cost scales with the whole page

Every `PluginFileAPI` element call costs roughly proportional to the
page's **total element count**, not your selection — seconds per call on
a page of a few hundred strokes.

- Only need a few elements? `getElementNumList` + a few `getElement`
  calls beats `getElements` (up to a point — cap and fall back to a full
  read past some count).
- Writing? Batch everything into one `insertElements`/`modifyElements`/
  `deleteElements` call — one big call ≈ one small call in cost; N
  separate calls ≈ N× the time. No cheap "update one element" exists.
- Need real speed? Move element I/O into a native module (bypasses the
  JS↔native bridge — the dominant per-element cost) or consider
  background execution (Headless JS / a Java thread).
- `getCacheElement` (`PluginCommAPI`) is undocumented — avoid until its
  semantics are confirmed.

---

## `getElements` is unsafe during any page-turn gesture

Calling it from a motion listener during a page-turn crashes the note
app (native `SIGABRT`). `getCurrentPageNum()` is **not** a reliable
guard — it can still report the old page mid-transition, for both
`ACTION_DOWN` and two-finger `ACTION_UP`.

Restrict `getElements` to single-finger-tap `ACTION_UP` only, guarded by
both: (a) `pointerCount > 1` seen during any `ACTION_MOVE` → treat as
multi-touch; (b) DOWN→UP travel distance > ~80px → treat as a swipe.
`action=261` (second-finger POINTER_DOWN) is never forwarded, so event
type alone can't detect multi-touch.

```javascript
let multiTouch = false, x0 = 0, y0 = 0;
onMsg: m => {
  if (m.toolType !== 1) return;
  if (m.action === 0) { multiTouch = false; x0 = m.x; y0 = m.y; return; }
  if (m.action === 2) { if (m.pointerCount > 1) multiTouch = true; return; }
  if (m.action === 1) {
    const swipe = multiTouch || (m.x - x0) ** 2 + (m.y - y0) ** 2 > 80 ** 2;
    if (!swipe) onSafeTap(m.x, m.y); // also compare getCurrentPageNum() vs DOWN-time value
  }
}
```

---

## Motion listener after a link-triggered page navigation

Works as you'd hope: fires normally on the destination page with no
re-registration, and `getCurrentPageNum()` already reflects the new page
immediately — no lag. A finger `ACTION_DOWN` on a stroke link fires
*before* the jump completes, usable as an early hook.

---

## Tight-polling for page arrival, without a timer

Poll `getCurrentPageNum()` in a tight `await` loop — each await pumps
the runtime, no `setTimeout` needed (~25ms/poll typical).

Never run `getElements` on a target page concurrently with a
page-arrival poll — the SDK's element cache can return the *source*
page's data mid-navigation. Always serialize:

```typescript
await pollForPage(defPage);
await reloadFile();
await getElements(defPage, ...);
```

---

## `generateLassoPreview`

Want a PNG of the active lasso? Call `generateLassoPreview(path)`
*before* `setLassoBoxState(2)` — dismissing first gives no output. Use
the returned `result.imagePath`, not your input path. Wrap in try/catch
(missing dir/empty selection can fail it).

---

## `getElements` returns STROKE, TEXT, GEO

At least these three are confirmed. `LINK` and `PICTURE` are
unconfirmed — don't rely on them appearing until verified on your own
device.

---

## `recognizeElements`

`recognizeElements(elements, {width, height})` → `{success, result:
string}` (plain recognized text, e.g. `"Et"`). Expect ~2.4s for a short
word. Pass elements straight from `getLassoElements`; `size` = your
`getPageSize()` result.

---

## `reloadFile()` only refreshes the currently displayed page

Inserted on a page the user isn't viewing? `reloadFile()` won't surface
it — the user has to navigate away and back (twice) to see it, unless
you:

```typescript
await insertElements(filePath, targetPage, [el]);
await pollForPage(targetPage);
await reloadFile();
```

Don't run `getElements` on `targetPage` concurrently with the poll (see
*Tight-polling* above).

---

## `insertElements`'s return is unreliable for stroke links

Don't gate on `insertRes?.success` for a stroke-link insert — it can be
`null`/`undefined` even when the insert succeeded and rendered. Verify
via a `getElementNumList` diff or visual check instead.

---

## `modifyElements`/`replaceElements` on a stroke link batched with its own strokes

Modifying a stroke link's `userData` in the same call as the strokes its
own `controlTrailNums` references → **error 502**, even though every
element is real. Split into two calls: strokes first, link alone right
after. Same fix for `replaceElements` if a link and its referenced
strokes both appear in the array.

---

## `modifyElements` can report success without the write landing

A plain, single-element `modifyElements([el])` updating just `userData`
can return `{success: true}` while the field never actually changes —
confirmed by reading the same element back afterward. Not limited to
batches or links; an ordinary single-field update can silently no-op.
If later logic depends on that field (e.g. a state flag read on the
next interaction), read it back and retry the write a few times before
trusting it — see CORNER_CASES.md's "A write call's reported success
doesn't mean it actually applied" for the general pattern, confirmed
across `deleteElements`/`modifyElements`/`batchUpdatePageElements`.

---

## `showPluginView()`/`closePluginView()` resolve to a plain boolean, not `{success, result}`

Unlike almost every other SDK call, these two resolve directly to
`true`/`false` (confirmed against `NativePluginManager`'s own type
declaration). Checking `.success` on the result is always `undefined` —
silently miscategorizing every call as a "failure" if you log on
`!res?.success` the way you would for `{success, result}` APIs. Check
the boolean itself.

---

## Stroke re-insertion requires EMR rescaling

Points from `stroke.points.getRange()` are in that stroke's own
`maxX`/`maxY` EMR space — a new element lives in the page's native EMR
space (`PointUtils.getRealMaxX/Y(pageSize)`). Rescale before writing, or
the stroke lands in the wrong place:

```typescript
const sx = el.maxX > 0 ? pageMaxX / el.maxX : 1;
const sy = el.maxY > 0 ? pageMaxY / el.maxY : 1;
const rescaled = points.map(p => ({x: Math.round(p.x*sx + dx), y: Math.round(p.y*sy + dy)}));
```

- Positioning at a specific screen/px target (not just a same-space
  copy)? EMR axes are swapped/flipped vs. screen: EMR-X → screen height,
  EMR-Y → screen width (with a `W - value` flip). For a bbox, `minX` →
  screen top, `maxY` → screen left — not `minX`/`minY`. Get this backwards
  and strokes land in the right *area* but visibly offset.
- Computing an EMR delta? Convert the two real endpoints through
  `androidPoint2Emr` independently and subtract — never convert a bare
  delta directly (the axis flip makes it non-linear through the origin;
  can silently place the stroke off-page).

---

## Undo only covers the lasso pipeline

Want a plugin edit to be undoable? Route it through `lassoElements` +
`deleteLassoElements`/`insertGeometry`/etc. File-level `PluginFileAPI`
writes (`insertElements`/`deleteElements`/`replaceElements`/
`modifyElements`) are never recorded — no other undo lever exists.

---

## `lassoElements(rect)`: coordinates and selection semantics

- Coordinates must be integer Android/screen px — **error 107**
  otherwise. Convert EMR corners to screen individually and take
  min/max; don't feed EMR straight in (it's a swap+flip, not a scale).
- Don't trust `PointUtils.emrPoint2Android`'s per-model EMR-max table
  blindly — it can be wrong for a given device. Scale from the
  element's own `maxX`/`maxY` instead:
  `mtX = maxX/(pageSize.height-1)`, `mtY = maxY/(pageSize.width-1)`,
  `screen = {x: pageSize.width-1 - emr.y/mtY, y: emr.x/mtX}`.
- Selection is fully-inside-only — lasso a union bounding box to catch
  edge-crossing strokes.
- Confirm `getLassoElements` actually returns something before calling
  `deleteLassoElements` — empty selection → **error 904**.
- Avoid entirely in landscape split mode — can hang indefinitely for
  some rectangles (see *Orientation* below).

---

## `reloadFile` discards unsaved strokes; `insertElements` doesn't round-trip

- Calling `reloadFile()` after a file-level write on the open note
  discards any unsaved (cache-only) user strokes drawn since the last
  save. Combined with file writes being non-undoable, prefer the lasso
  pipeline for anything touching the open note.
- `insertElements` does not faithfully round-trip a read-back element —
  a delete-then-reinsert shifts its position. Don't use it to "restore"
  something unchanged.
- `reloadFile()` can hang forever — the promise never resolves, no
  error, no timeout. If you have a genuine need for it (see previous
  section), wrap the call in your own timeout race and treat a timeout
  the same as a failed reload; don't let it block a UI you can't then
  close.

---

## Orientation and landscape (split-page) mode

- `NativePluginManager.getOrientation()` (undocumented, cast to `any`):
  `0`/`2` portrait, `1`/`3` landscape.
- Landscape shows a **split half-page**, not a rotated full page.
  `getPageSize()` still reports portrait dimensions; real EMR max
  differs per rotation, and the EMR↔screen converters don't support
  split mode at all (they throw). `getPageRotationType` isn't
  implemented; no way to query which half is visible.
- Avoid the lasso pipeline entirely in landscape split mode — can hang
  indefinitely for some rectangles. Gate on `getOrientation()` and skip.

---

## `PEN_UP` element identity

Its `numInPage` is a session counter, not a persisted page index — won't
match `getElementNumList`. Use uuid-keyed lookups instead.

---

## Element rect/geometry fields must be integers, with real minimums

- `textBox.textRect` (and likely other element rects): non-integer
  coordinate (e.g. from averaging) → **error 107**, and fails the
  **whole** `insertElements` batch atomically. Always `Math.round()`.
- GEO `geometry.penWidth` has a hard minimum of **100** — below that →
  **error 107** (same atomic-batch failure).

---

## `showRattaDialog`'s return value

`showRattaDialog(tip, leftBtnText, rightBtnText, isSuccess)`: right
button → `true`, left button → `false`. `isSuccess` appears purely
cosmetic.

---

## Positioning a plugin-view element to match note content: px vs. dp

Note-rendering coordinates (`getPageSize()`, `PointUtils.*`,
`emrBboxToScreenRect`) are **physical pixels**. RN `View` styles and
`Dimensions.get()` are **density-independent pixels** (dp) —
`PixelRatio.get()` apart (e.g. 1404×1872 physical vs. ~994×1325 dp).
Divide a physical-px value by `PixelRatio.get()` before using it in a
style, or it renders ~1.4x too large and shifted. Only matters when
aligning to a specific note location — native element placement and
centered layouts are unaffected.

---

## JS freezes silently when the host loses foreground focus

If a tap might have been intercepted by native UI (OS switches away
from the note): the JS side can freeze mid-flight with **zero** log
output, ever — not delayed, gone. Don't use logcat to confirm what fired
in this scenario; check observable on-device behavior instead (did the
expected UI/note change actually happen).

---

## One tap can dispatch to more than one plugin entry point at once

A single physical tap that overlaps both a native plugin button (a
toolbar/sidebar icon) and something the plugin itself reacts to (e.g. a
motion listener watching for taps on note content) can fire **both**
independently — the button's own press handler and the motion
listener's handler both run, with no built-in mutual exclusion between
them. Don't assume "one tap, one reaction."

## Two `showPluginView()`/`closePluginView()` cycles landing close together can wedge touch input

If a tap fires two separate plugin reactions each with their own
plugin-view show/close cycle — even *sequentially*, one finishing
before the other starts — the two native attach/detach sequences can
race closely enough to desync React Native's own touch-gesture
responder. Symptom: `Got DOWN touch before receiving UP or CANCEL from
last gesture` in logcat, and ink input silently stops working
afterward (native toolbar buttons keep working — a different touch
path). Recovery requires deactivating/reinstalling the plugin. Avoid
letting a tap-driven reaction start a fresh view cycle right on the
heels of another operation's own cycle if at all avoidable; no fully
reliable JS-side prevention is known yet.

---

## A stroke Link's own tap-to-navigate sometimes just never fires — binary, not slow

A tap on a stroke Link (`category=1`) that hits it cleanly and should
navigate the note can occasionally do nothing at all — no page turn,
no error, nothing. Confirmed via 16 labeled on-device runs with
per-poll timing: this is not a "sometimes slow" issue. Either
`getCurrentPageNum()` already reflects the target page on the very
first check after the tap (effectively instant, no waiting needed at
all), or it never reflects it within a multi-second poll window — no
run ever landed in between. Waiting longer than a handful of quick
checks buys nothing; if it hasn't happened almost immediately, it
isn't going to.

A full-note operation that reads every page's elements (e.g. a forced
rescan) has been observed to unstick a reference in this state
afterward — mechanism unconfirmed (no `reloadFile()` call is involved;
plausibly some side effect of the sweep itself or of that operation's
own plugin-view show/close cycle), but reliable enough on-device to be
worth suggesting to the user as a recovery step over a plain retry,
which was tried and confirmed *not* reliable.

## Runtime permissions (`PluginManager.hasPermission`/`requestPermission`)

`requestPermission(name)` throws `PluginException: This permission has
not been declared.` unless `name` is also listed in `PluginConfig.json`'s
`uses-permissions` array — the SDK's own type-comments for these two
methods say nothing about this; it's only in
https://docs.supernote.com/en/plugin-base/permission.md. Declare every
permission you'll ever request, e.g.:

```json
"uses-permissions": ["plugin.permission.FILE:WRITE", "plugin.permission.FILE:DELETE"]
```

Requesting two different permissions back-to-back (e.g. FILE:READ then
FILE:WRITE) shows two separate native dialogs, not one combined prompt
— plan the UX/copy accordingly. `requestPermission`'s result: `0` =
denied, `1` = allowed this time, `2` = always allow.

Community-reported (r/Supernote_dev, not independently confirmed here):
requesting a name that isn't in `uses-permissions` can throw inside the
native module in a way that never rejects the JS promise — it escapes
synchronously and can kill the plugin process outright, uncatchable by a
try/catch at the call site. Reason enough to always declare every
permission you'll ever request, not just handle the documented
`PluginException` defensively.

The dialog's **title** is fixed and host-generated per permission (e.g.
"Unable to read files" for `FILE:READ`) — `requestPermission(name,
desc?)` only lets you set the body text, not the title, and the title
alone doesn't name your plugin. If the dialog could appear without an
obvious trigger the user just performed (e.g. a background check,
rather than right after tapping something plugin-specific), lead the
`desc` with the plugin's own name — otherwise the user has no way to
tell which plugin is asking.

`FILE:READ` is a real, requestable permission — despite `hasPermission`/
`requestPermission`'s own type-comments listing only `FILE:WRITE`,
`FILE:DELETE`, and `INTERNET` as supported names. Without it,
`PluginFileAPI.getPageSize` fails with `{success:false, error:{code:1503,
message:"File read permission has not been requested, so related APIs
cannot be called."}}`, and `PluginFileAPI.getElements` fails more quietly
— `success:true` but an empty result — rather than an error. This applies
even to the file the user currently has open; there's no exemption for
"your own" plugin view's file.

This file-read/write/delete permission set only gates `PluginFileAPI`
(direct file I/O, bypassing the host's own editing session). It does
**not** gate `PluginCommAPI`'s interactive lasso pipeline
(`lassoElements`/`getLassoElements`/`deleteLassoElements`) — confirmed by
requesting only `FILE:READ` and successfully deleting elements through
that pipeline with no `FILE:WRITE` declared or granted at all. Want to
modify/delete elements without a permission prompt? Drive it through the
lasso pipeline instead of
`PluginFileAPI.insertElements`/`deleteElements`/`replaceElements` — it's
bounded to what's currently on-screen, but skips this permission
entirely (and is undoable, see above).

`FILE:DELETE` does **not** gate `deleteElements`/`deletePageElements`.
Per the official docs (docs.supernote.com/en/plugin-base/permission,
"Permission Dependencies"): deleting elements removes note content,
which counts as a file *modification*, so it's validated against
`FILE:WRITE` like every other `PluginFileAPI` write call.
`FILE:DELETE` is for file-level deletion instead (deleting a whole
file/note) — a plugin that only inserts/modifies/deletes elements within
the currently-open note, and never deletes a file itself, has no use for
it. Don't declare it just because the plugin calls something with
"delete" in the name.

Community-reported (r/Supernote_dev, not independently confirmed
here): on Chauvet `3.29.43_beta`, a missing `FILE:READ` can gate
`PluginFileAPI.getPageSize` *silently* — no error response, just an
unusable result, with the actual denial (`PluginSec: DENY
reason=sdcard_no_read`) visible only in logcat. The symptom looks
exactly like an unrelated bug (e.g. "the lasso selects nothing"), with
permission never suspected. Prefer `PluginCommAPI.getPageDisplaySize()`
over `PluginFileAPI.getPageSize()` when you only need the *current*
file's size — it's not gated by `FILE:READ` at all. More generally: a
permission-gated API silently regressing after a firmware update isn't
limited to this one call, so don't assume a working integration stays
working across firmware bumps without retesting.

Community-reported: `INTERNET` is gated for every outbound socket, not
just JS-level `fetch`/`XMLHttpRequest` — a native module opening its
own socket without going through the JS permission check still fails
(`SocketException`, no NETWORK permission), visible only in logcat, not
as a catchable JS error unless the native code explicitly forwards it.

Community-reported: an "allow this time only" grant (`requestPermission`
result `1`) doesn't persist across a plugin restart — check
`hasPermission` again on every launch rather than caching a grant from
a previous session. A dialog dismissed without an explicit choice
resolves as `-1`; treat it as a denial, but don't loop-retry
immediately — the same dialog will simply reappear the next time the
operation is actually attempted.

Permission removed in device settings after a grant? `requestPermission`
no longer offers "Allow" — the dialog only routes the user to Settings,
and the call resolves `0` as soon as it closes, before they've acted
there. Don't report that as a denial; cancel the operation and let the
user retry. Don't cache grants either: `hasPermission` takes a couple of
ms, so check it live per operation — a cached result goes stale the
moment the user changes it in Settings.

## `userData` didn't survive a round trip on Chauvet 2.26.40/3.29.43 — fixed in 3.29.44/2.26.41

On the affected builds, `userData` set via `insertElements` wasn't
returned by any read path (`getElements`, `getElement`,
`getLassoElements`) — not even reading back the same element right
after inserting it. Anything tagging its own elements via `userData`
(the SDK's only supported way to persist plugin-owned state on an
element) was broken. Confirmed fixed on 3.29.44/2.26.41 — update
`sn-plugin-lib` and firmware together if you still hit this.

---

## `batchUpdatePageElements`'s delete component silently does nothing (confirmed bug, reported to Ratta)

Want to combine an insert and a delete into one round-trip via
`PluginCommAPI.batchUpdatePageElements(deleteNumList, elements, page)`?
Don't rely on it yet — the delete half doesn't actually delete anything
on this SDK build, for a single valid, currently-existing target, with
no bogus entries involved. The call still returns `{success: true,
result: true}`, and the insert half works correctly on its own. Mixing
in an additional bogus/nonexistent delete target makes it worse: the
insert can then silently fail too, in the same call, still reporting
success. There's no way to detect either failure from the response —
`result` is a plain boolean, not a per-item breakdown. Not usable for
anything that needs the delete to actually happen; use the separate
`insertElements`/`deleteElements` calls instead until this is fixed.

Also: `batchUpdatePageElements`/`insertPageElements`/`modifyPageElements`
all want `getPageDisplaySize()`, not `getPageSize()`, for position data
on the current page per their own docs — in practice the two returned
identical values in portrait/non-split testing, but confirm on your own
target orientation before mixing page-size sources.

---

## `sn-plugin-lib` version drift to check before upgrading

Community-reported (r/Supernote_dev, not independently confirmed
here) — if you bump `sn-plugin-lib` past whatever version this project
is pinned to, check for these breaking changes along the way:

- `addPluginLifeListener` was renamed to `registerPluginLifeListener`,
  with a shape change, at `0.1.65`.
- `generateDocImage` was renamed to `generateCurrentDocImage` and
  gained a new required parameter, also at `0.1.65`.
- The `showPluginView(int)` overload was removed from the SDK's own
  TypeScript types at `0.1.43`, even though the device firmware itself
  still supports it — a reflection-based workaround exists but is
  firmware-fragile.
- A newer, separate element-CRUD family
  (`modifyPageElements`/`insertPageElements`/`deletePageElements`/
  `batchUpdatePageElements`, all on `PluginCommAPI`, operating on the
  *current* file) exists as of `0.1.65`, distinct from the
  `PluginFileAPI` family (`modifyElements`/`insertElements`/
  `deleteElements`, operating on an explicit file path) documented
  elsewhere in this file. `batchUpdatePageElements`'s delete-does-nothing
  bug (above) applies to both families' equivalent call.
- `PointUtils.getNotePageSize` was removed with no replacement.
- At `0.2.x` (Chauvet 3.30.45/2.27.42), coordinates switch from EMR to
  Android pixels — but **PEN_UP payload points are still EMR** while
  `getElements` returns px (reported to Ratta). Comparing a just-drawn
  stroke with page content? Stay on `0.1.65` until that's fixed.
- When moving to px, re-derive any size threshold tuned in EMR: the
  EMR/px ratio is device-dependent (A5X ≈ 11.2, Manta ≈ 8.45), so make
  it relative to `getPageSize`, not a fixed constant.

---

## Build/deploy pitfalls

Community-reported (r/Supernote_dev, not independently confirmed
here):

- Reinstalling an already-installed plugin from Settings → Apps →
  Plugins reads the host's own managed copy at
  `MyStyle/Plugins/<name>.snplg` — pushing a fresh build to
  `MyStyle/` root and then tapping a passive "reinstall" action can
  silently rerun the *old* build. Either push directly to
  `MyStyle/Plugins/<name>.snplg`, or use "Add Plugin"/"Install
  plugin" to explicitly browse to and pick the freshly-pushed file
  each time (the latter is what this project's own build/deploy
  method already does, which avoids this trap by construction).
- Native (Kotlin/Java) changes need `com.ratta.supernote.pluginhost`
  force-stopped after a push to take effect — only JS/TS changes
  hot-reload via the bundle. Not relevant unless the plugin adds a
  native module.
- `adb logcat`'s default "chatty" filter drops repeated identical
  lines, which can hide relevant repeated log output (e.g. plugin-host
  init messages). Use `adb logcat -P ""` to disable it, or filter by
  PID instead of relying on the default dedup behavior.

---

## Navigate to a page from the plugin's own UI

Want to open a page without a native link to tap? `PluginCommAPI.jumpToPage(page)`
(0-based) does it and lands immediately. Close your plugin view first.

## Show part of any page inside your plugin view

`PluginFileAPI.generateNotePng({notePath, page, times: 1, pngPath, type: 0})`
renders any page of a note — not just the current one — to a PNG at
screen resolution (1404×1872 here), about a second per page. To show a
region, put an absolutely positioned `<Image>` inside a fixed-size
`overflow: 'hidden'` view instead of writing a cropped file.

Element coordinates are in screen pixels, but React Native layout is in
points: divide by `PixelRatio.get()` (1.4125 on an A5X), or every offset
lands in the wrong place.

## A stroke's `maxX`/`maxY` isn't always the page's

A stroke can carry another device's EMR scale (e.g. `20967×15725` on a
page whose own is `15819×11864`); the device still draws it correctly,
normalized to the page. Convert its points to page scale **once**
(`point × pageMax / strokeMax`), then use the page's
`PointUtils.getRealMaxX/Y(pageSize)` for anything after that — reusing
the stroke's own max scales it twice and shifts it toward the top-right.
