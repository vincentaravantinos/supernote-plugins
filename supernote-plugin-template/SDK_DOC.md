# Supernote Plugin SDK — Reference Supplement

A complement to the official plugin-SDK docs (https://docs.supernote.com/en),
covering behavior they don't document or leave ambiguous. Written for plugin
authors using the API: each section states how an API behaves and how to use it
correctly.

---

## Picture elements: `picture.picturePath` is not stable across a round-trip

When you insert a picture element you supply a real on-disk path (e.g. a bundled
asset under your plugin directory). After the element is saved and read back via
`getElements` / `getLassoElements`, its `picture.picturePath` is replaced with an
SDK-internal cache reference of the form
`/storage/emulated/0/.data/plugin/<millis>.png`. That cache path often does not
exist on disk even though the picture renders correctly (the image bytes are
stored with the note).

- Treat `picture.picturePath` from a read-back element as opaque; do not rely on
  it pointing to a readable file.
- `modifyElements` on a picture reads the source image from `picture.picturePath`
  and fails with **error 1211** ("PNG file does not exist. Cannot call the
  API!") if it doesn't resolve to a readable file — even when you only intend to
  change `userData`. Before calling `modifyElements`, re-assign
  `picture.picturePath` to a path you control (e.g. re-resolve the bundled asset
  via `PluginManager.getPluginDirPath()`).

The cache directory `/storage/emulated/0/.data/plugin/` accumulates one
`<millis>.png` per picture insert and is not cleaned up (files persist after the
note is deleted). This is device-side; a plugin cannot manage it.

---

## Lassoed elements are stale after a move — read and write via `getElements`

The elements from `getLassoElements` (the user's selection passed to your button
handler) can be a **stale snapshot** of an element that has been moved:

- **Position is stale.** A moved picture's `picture.rect` from `getLassoElements`
  is the pre-move position. (For pictures no other position field is populated:
  top-level `rect`, `x/y`, `boundingRect` are absent; `maxX/maxY` are page EMR
  dimensions, not a position.) `getElements` returns the current position.
- **Identity is stale.** The lassoed element's `numInPage` can also be stale, so
  `modifyElements([lassoedElement])` targets the wrong slot and **silently fails
  to persist** while still reporting success.
- **`uuid`/`numInPage` from `getLassoElements` are not guaranteed to match** the
  same stroke's `uuid`/`numInPage` from `getElements` — don't use them to
  correlate a selection across the two APIs.

Use the lassoed element only to identify which element/section the user selected.
For both reads and writes, resolve the element fresh from `getElements` (matched
by a stable key you control, e.g. your own `userData` id), after `saveCurrentNote`
so the move is reflected.

---

## `modifyElements` cannot resize a picture; a committed move shrinks it

- `insertElements` honors a picture's `rect` (size and position).
- `modifyElements` updates `userData` but does **not** apply a picture's `rect`;
  it cannot resize a picture.
- Committing a *move* of a picture — via any save, including the app's autosave
  when the user taps away after dragging — rescales it to ~14×14 px regardless of
  its original size. Position is preserved; size is corrupted. Reproducible with
  no plugin involved.

To set or restore a picture's size, delete and re-insert it.

---

## Always dismiss the lasso before returning — `setLassoBoxState(2)`

`setLassoBoxState(state)`: `0` = show; `1` = hide the menu but keep the selection;
`2` = commit the selection back to the page and release it.

Any operation with an active lasso — the user's selection that triggered your
button, or a `lassoElements(rect)` you opened yourself — must close it with
`setLassoBoxState(2)` before the handler returns, and before any file-level
mutation. There is a single global lasso selection, so one `setLassoBoxState(2)`
closes whatever is open. Closing does not undo committed inserts/deletes.

Leaving a lasso open across a mutation (`insertElements` / `deleteElements` /
`saveCurrentNote`) makes the host's plugin-facing element list drift from the note
model. The drift is cumulative and silent: mutations begin returning
`success: true` while doing nothing, until the note app is restarted.

```
// Mutating the user's selection: mutate, then close at the end.
deleteLassoElements();
insertElements([...]);
setLassoBoxState(2);

// Opening a lasso only to read: close immediately after reading,
// before any mutation.
lassoElements(rect);
const els = getLassoElements();
setLassoBoxState(2);
insertElements([...]);
```

`setLassoBoxState(2)` does not replace `reloadFile()` after an insert (see below).

**`deleteLassoElements` can report success without persisting, on some
devices/firmwares.** Reported on Manta (and at least one other device); works
correctly on A5X and Nomad. The strokes briefly disappear, then the page
re-renders them — nothing is actually removed, independent of whether
`setLassoBoxState(2)` is called afterward. No known workaround; verify the
deletion actually stuck (e.g. re-read the page) on devices where this matters.

---

## The open note renders a cached copy; surface writes with `reloadFile`

An open note does not render its real `.note` file directly — it renders a
**cached copy**. `insertElements` / `deleteElements` write the **real** file; the
host then syncs real→cached **asynchronously**, and that sync may not have
completed when the write call returns.

- **Reads of the open note come from the cached copy.** `getElements`,
  `getElementNumList`, and the other element reads on the currently-open note read
  the cached copy, so immediately after a write they can return stale data —
  inserts not yet visible, deletes still present — while still reporting success.
  The staleness can persist indefinitely, not just briefly. A before/after
  `getElementNumList` diff to detect just-inserted elements therefore returns
  nothing unless you `reloadFile` between the write and the second read.
- **Do not `saveCurrentNote` immediately after a write.** `saveCurrentNote` writes
  the cached copy back to the real file; if the real→cached sync hasn't landed it
  overwrites the real file with the stale cache and discards your write. If you
  need `saveCurrentNote` to flush user strokes, call it *before* the plugin write.
- **Use `reloadFile()` to surface a write.** It reloads the cached copy from the
  real file, deterministically reflecting the write.

```
insertElements([...]);   // writes the real file
// no saveCurrentNote here
reloadFile();            // cached := real; the change now renders
```

`modifyElements` can return **error 102** ("This app is not allowed to use this
API. Please call a different API.") when the note is not in a stable editable
state (mid-reload, just after a crash, during a hung operation). Treat a stable,
loaded note as a precondition for `modifyElements`.

---

## `getElements` argument order is reversed vs. all other file APIs

`PluginFileAPI.getElements(page, notePath)` takes `page` first and `notePath`
second. Every other `PluginFileAPI` call that takes both — `insertElements`,
`modifyElements`, `deleteElements`, `getElement`, `getPageSize`,
`getElementNumList`, `getElementCounts` — takes `notePath` first and `page`
second. Pass them in the wrong order and TypeScript will catch the type error
(string vs. number), but the asymmetry is easy to miss.

---

## Stroke links (`Link.category = 1`)

A stroke (handwritten) link is a `Link` element with `category = 1` whose
`controlTrailNums` lists the `numInPage` of the strokes that form the link.
When recreating one with `insertElements`:

- `controlTrailNums` references strokes by page number, which change when the
  strokes are re-inserted. So re-insert the member strokes, determine their new
  `numInPage`, and set `controlTrailNums` to those. `controlTrailNums` is treated
  as a set — order is irrelevant.
- Empty `controlTrailNums` → **error 510** ("Stroke link has no control stroke
  numbers. Cannot call the API.").
- Empty/zero area rect → **error 509** ("Invalid link area. Please set it
  again!"); you must pass a non-zero `X/Y/width/height`.
- For `category = 1` the SDK **ignores the passed area and recomputes it** from
  `controlTrailNums` (the strokes' bounding box plus a few px of padding). The
  rect you pass is only a non-empty placeholder to clear validation; the final
  area is device-controlled and cannot be widened from the plugin. (An
  interactively-created stroke link reserves extra room for its auto-added link
  icon; a re-inserted one gets the tight bounding box, so the icon falls outside
  the clickable area.) Text links (`category = 0`) do honor their passed rect.

## Text links (`Link.category = 0`) can be built via raw `insertElements`

`PluginNoteAPI.insertTextLink(textLink)` is not the only way to create a
text link — a raw `Link` element (`category = 0`) works fine through the
same generic `createElement(ELEMENT_TYPES.LINK)` + `insertElements(filePath,
page, [el])` path used for every other element type, including cross-page
(the target `page` argument is honored normally; nothing link-specific
about cross-page insertion).

- The link's fields live **nested under `el.link`**, not flat on the
  element — matching the `el.textBox` / `el.geometry` pattern for TEXT/GEO
  elements. Set `el.pageNum` (top-level) for the page, and inside `el.link`:
  `category: 0`, `X`/`Y`/`width`/`height` (page coordinates), `style`,
  `linkType: 0` (jump to note page), `destPath`, `destPage`, `fontSize`,
  `fullText`, `showText`, `italic`.
- **A missing `reloadFile()` looks exactly like a broken/non-functional
  link.** `insertElements` reports `success: true` and the link is genuinely
  there and tappable, but the display keeps rendering the stale cached page
  until something forces a refresh — observed: it stayed invisible across
  two separate visits to the target page, then appeared unprompted after
  the device's screen was turned off and back on. Call `reloadFile()` right
  after inserting, the same as any other element type — don't mistake the
  stale render for the link itself being broken.
- `PluginFileAPI.insertNotePage({notePath, page, template})` inserts a real
  new page into the current note (`removeNotePage` deletes one), but does
  **not** move the current view to it — `getCurrentPageNum()` is unchanged
  immediately after a successful insert. `PluginCommAPI.getNoteSystemTemplates()`
  returns template objects whose `vUri` (e.g.
  `android.resource://com.symbol_definition/drawable/style_white`) does
  **not** work as the `template` param — fails with **error 802**
  ("Background template file does not exist!"), apparently because the
  authority in that URI is a placeholder, not this plugin's or the host's
  real package id. The bare `name` field (e.g. `"style_white"`) works.
  `getNotePageTemplate(notePath, page)` also returns a `name`, but a
  device-specific variant (e.g. `"style_white_a5x"`) that fails the same way
  — use `getNoteSystemTemplates`, not `getNotePageTemplate`, as the source
  for a `template` value. Also note: unlike the `{success, result}` shape
  every other `PluginFileAPI`/`PluginCommAPI` call in this doc returns,
  `getNoteSystemTemplates()` resolves to the template array **directly**.

---

## Geometry elements

- `Geometry.type` is one of `straightLine`, `GEO_circle`, `GEO_ellipse`,
  `GEO_polygon`. A `GEO_polygon` renders an **outline** through its `points`
  (not a filled shape) — to fake a filled rectangle, stack concentric polygon
  rings with a thick `penWidth`.
- `penType` only has **solid** pens (10 = fineliner, 1 = pressure, 11 = marker,
  14 = calligraphy). There is **no dashed/dotted line style** for geometry; a
  dashed border exists only for link elements (`Link.style = 2`) and the lasso
  box. A dotted outline must be faked from many short segments.
- `penWidth` scales roughly 100 units per on-screen px (≈18000 renders a ~180px
  band); `penColor` accepts only specific palette values (e.g. `0x00` black,
  `0x9D` dark gray, `0xC9` light gray, `0xFE` white). `penType` 0 is rejected.
- `points` are Android screen coordinates (relative to top-left), not EMR.

---

## Render order is fixed by element type, not by insertion order or layer

The device composites a page in a fixed order **by element type**, not by element
num (insertion order) and not overridable per-layer: **text boxes draw beneath
handwriting and geometry**. So a stroke or `GEO_polygon` always covers a text box
that overlaps it, regardless of which was inserted/created first or what layer
either is on. (Confirmed both interactively — drawing ink over an existing text
box hides the text — and via the SDK.) Within the "above text" group, strokes and
geometry order by insertion num as expected.

Consequence: you cannot place a text box on top of a geometry fill. A white fill
used to hide content will also hide any text box under it; there's no insertion
order or `layerNum` that lifts the text above the fill.

---

## Plugin event listeners (`PluginManager`)

For reacting to user input outside the plugin button:

- **`registerEventListener(EventType.PEN_UP, registerType, listener)`** — fires
  when the pen lifts after **drawing**; `listener.onMsg(data)` receives the
  element(s) just drawn. It does **not** fire when the user *moves* a selection
  (drags an already-selected element), so it can't detect an element move. The
  SDK comment notes only `event_pen_up` is supported via this call.
- **`registerMotionListener(registerType, listener)`** — raw touch. `onMsg(m)`
  receives a `MotionEvent`: `action` (0=DOWN, 1=UP, 2=MOVE, 3=CANCEL), primary
  `x`/`y`, `pointers[]` (each `x/y/pressure/toolType/pointerId`), `pointerCount`,
  `toolType` (1=finger, 2=pen), `downTime`/`eventTime`. It **does** fire
  throughout a selection-drag, so `ACTION_UP` is a usable "gesture ended" signal.
  Caveats: it fires for *every* touch (draw/scroll/tap), `ACTION_MOVE` streams at
  high frequency (cheap to ignore with an early `action` check), and the payload
  carries **no element identity** — only coordinates. To know *what* moved you
  must correlate the touch position with element rects yourself (and the `UP`
  event carries `downTime` but not the down coordinates, so capture the start
  point on `ACTION_DOWN` if you need it).
- `registerType`: 0 = always first, 1 = normal, 2 = always last (ordering when
  multiple plugins register the same event).

---

## Toolbar button labels are fixed for the open toolbar

`PluginManager.registerButton(type, appTypes, {id, name, icon, ...})` sets the
button label (`name`) at registration. There is **no** call to change a label
in place — only `unregisterButton(id)`, `getButtonState`/`setButtonState`
(enable/disable), and re-registering.

Re-registering with the same `id` and a new `name` does **not** relabel the
button on a lasso toolbar that is **already open**; the new label only takes
effect the next time the toolbar opens. The host snapshots button definitions
when the toolbar renders. Combined with the fact that **no event fires when a
selection is made or the lasso menu opens** (the only events are `PEN_UP`,
`IMPORT_STICKER`, `MOTION_EVENT`, and the button listener fires on *press*), a
plugin **cannot** make a lasso-toolbar button's label reflect the current
selection — there is no moment at which it can both know the selection and
update the label before the toolbar paints. Plan for a fixed label.

Multiple lasso-toolbar buttons are supported: at least **three** `type = 2`
buttons registered by the same plugin all appear simultaneously and fire
independently (no known cap below 3; more untested). Sidebar buttons
(`registerButton(1, ['NOTE'], {...})`) also work, are visible whenever a note is
open, fire `onButtonPress` the same way, and are not gated by an
`editDataTypes`/selection restriction.

---

## JS timers — and `requestAnimationFrame` — don't fire while the plugin is idle

`setTimeout` / `setInterval` callbacks only run when the JS runtime is being
ticked by something else — a native event (button press, motion event) or an
in-flight `await` resolving. While the plugin sits idle (no user input, nothing
awaiting), the event loop is **not pumped** and scheduled callbacks do **not**
fire; they flush late, the next time the runtime is woken. Verified with a
`setInterval` heartbeat: silent at rest, ticking only during an active operation.

**`requestAnimationFrame` is subject to the same restriction**, including the
common double-rAF "wait for the next frame to have committed" pattern used to
avoid the render race described in *`showPluginView()`'s return value doesn't
guarantee a visible refresh*, further down this file. If the device goes idle
right after the first `await` inside that wait, the queued `rAF` callbacks
simply don't run — not for a moment, but indefinitely — until some *unrelated*
later touch/button press pumps the runtime again. Confirmed on-device: a
double-rAF wait sat unresolved for 96.9 seconds, resolving the instant a
different button was pressed.

Consequences:
- Do not rely on a deferred timer to do work after user input ends (e.g. a
  debounce that runs "300 ms after the last touch"). It will not fire until
  the next touch. Trigger such work directly from the input event instead, and
  coalesce with a guard/flag rather than a timer.
- An indefinitely-deferred `await` (timer or `rAF`) is worse than one that
  simply fails: it can make an operation that appears abandoned actually
  resume much later, concurrently with whatever the *next* operation started
  in the meantime. If that later operation was let through by some staleness
  self-heal on a lock the first operation was still (if invisibly) holding,
  both can end up mutating the same data at once. Prefer not awaiting `rAF`/a
  timer across a point where the user could plausibly go idle; if a render
  race genuinely needs to be waited out, bound the wait with a real timeout
  rather than trusting it to always resolve promptly.

## Non-blocking UI: the plugin's own view

The native dialogs (`NativeUIUtils.showRattaDialog`, `showErrorTipDialog`, and
`alert`) are **blocking modals** — they suspend the calling operation, so they
can't show progress *during* one. `showRattaDialog(tip, leftBtnText,
rightBtnText, isSuccess)` takes arbitrary text. The only non-blocking UI surface
is the plugin's **own React view**, toggled with `PluginManager.showPluginView()`
/ `closePluginView()` (the component registered via `AppRegistry`). Showing it
does not block JS execution, so an operation can `showPluginView()`, do its work,
then `closePluginView()` in a `finally`. There is no separate toast or spinner
primitive.

**Translucent backgrounds do alpha-blend correctly.** An earlier version of
this note claimed e-ink couldn't alpha-blend and a translucent backdrop would
render solid, blanking the canvas underneath — contradicted by direct
on-device testing (`symbol_definition`'s CR-020: a `rgba(0,0,0,0.5)` backdrop
dimming the screen around a highlighted area rendered correctly, real
translucency, content visible through it). Whatever the original claim was
based on, it doesn't hold up as a general rule — don't assume a translucent
`backgroundColor` will fail; try it.

**`alert()` is silently suppressed while `showPluginView` is active** — calling
it while the plugin view is showing does nothing, no dialog appears. This has
been mistaken for "`alert()` isn't wired up in the plugin host at all"; in
practice it works fine as a blocking modal once the plugin view is closed
(`closePluginView()` before `alert()`, or before any blocking dialog). If
`alert()` still appears to no-op after closing the view, fall back to
`showRattaDialog` for the user-facing message.

`showPluginView` renders a fully interactive surface, not just a display layer —
a `TouchableOpacity` (or any pressable RN component) inside the `AppRegistry`
component receives taps and `onPress` fires normally.

---

## Performance: element I/O cost scales with the whole page, not your selection

Every `PluginFileAPI` element call pays a cost proportional to the **total number
of elements on the page**, not to how many elements the operation actually
touches. On a page of a few hundred handwritten strokes each call runs for
seconds, so a collapse/expand-style operation made of several calls can take 10+
seconds even when the user selected only a handful of strokes. Rough magnitudes
(order-of-magnitude, not exact):

| Call | Cost driver | Relative cost |
|---|---|---|
| `getElements(page, path)` | marshals **every** element across the JS bridge | high — ~tens of ms per element on the page |
| `getElementNumList` | returns only the num array | ~an order of magnitude cheaper than `getElements` |
| `getElement(path, page, num)` | one element | cheap (~tens of ms total) |
| `insertElements` / `modifyElements` / `deleteElements` | rewrites/reprocesses the whole page file | high, **and roughly fixed regardless of how many elements you pass** (1 or 30 cost about the same) |
| `saveCurrentNote` | persists the whole note | high |
| `reloadFile` | re-renders the page | moderate |

Practical consequences:

- **Reads — fetch only what you need.** Don't call `getElements` if you only need
  a few specific elements or just their nums. `getElementNumList` + a few
  `getElement` calls is much cheaper than the full read, because `getElement` is
  cheap and the full read marshals the entire page. The crossover is high (dozens
  of `getElement` calls still beat one `getElements`), but past some count the
  full read wins — cap it and fall back. (`getElement`/`getElementNumList` read
  the cached copy, same as `getElements`.)
- **Writes — minimise the *number* of calls, not their size.** Because each
  write call reprocesses the whole page, batching many elements into one
  `insertElements` is essentially free relative to the per-call cost, while making
  two separate write calls roughly doubles the time. There is no cheap "update one
  element" — `modifyElements` on a single element costs about as much as inserting
  many. This per-write cost is the hard floor for an operation's latency on a
  dense page.
- The biggest lever for the write floor is to do the element I/O in a **native
  module** (next section), which avoids the JS↔native bridge marshalling; the
  host-side commit/render still runs, but the per-element bridge cost disappears.

## Beyond the JS bridge: native host API and background execution

- **`HostCommonAPI`** (the Java host surface, in
  `node_modules/sn-plugin-lib/android/.../api/HostCommonAPI.java`) exposes the
  full element API — writes (`insertElements`, `modifyElements`, `deleteElements`,
  `replaceElements`, `insertGeometry`, `insertText`), reads (`getElements`,
  `getElement`, `getElementCounts`, `getElementNumList`, `getLastElement`), and
  `PluginAppAPI.readTrailsFromFile(path)` plus trail-cache access. Calling it from
  a native module bypasses the React Native JS↔native bridge, which is the main
  per-stroke cost of `points.size()` + `getRange()` (read) and `createElement` +
  `setRange` (write). The host-side commit/render still runs regardless of caller.
- **Background execution** is possible via React Native Headless JS or a Java
  background thread.
- **`getCacheElement` (PluginCommAPI)** exists but is undocumented; likely a
  cache-backed element read. Semantics unconfirmed — avoid until documented.

---

## `getElements` is unsafe during any page-turn gesture — skip multi-touch entirely

Calling `getElements` from a motion listener handler during a page-turn gesture
crashes the note app with `std::out_of_range` SIGABRT on the Binder thread. The
crash is in native code at a fixed offset in `libc++_shared.so` and is
consistently reproducible.

**ACTION_DOWN is always unsafe.** Native starts modifying the page's element data
structures at the very beginning of a gesture. `getCurrentPageNum()` at that
moment may still return the old page number, so a page-change guard does not
reliably detect that a transition is in progress.

**ACTION_UP is unsafe for two-finger gestures.** For a two-finger swipe,
`turnPage` and `ACTION_UP` fire simultaneously. `getCurrentPageNum()` still
returns the old page at that instant, so a page-change guard passes — but native
is already inside `saveNoteData / defragTrails`, which modifies the element
vector. Calling `getElements` here crashes identically to the ACTION_DOWN case.

**Safe pattern**: restrict all `getElements` work to ACTION_UP of single-finger
taps. The SDK only delivers `action=0`, `action=1`, `action=2` (MOVE), and
`action=3` (CANCEL) — `action=261` (POINTER_DOWN for the second finger) is **not**
forwarded, so multi-touch cannot be detected from event types alone.

Use two complementary guards:

1. **MOVE-based**: during `action=2` MOVE events, if `pointerCount > 1`, a
   second finger is active → set a flag.
2. **Distance-based**: record finger position at `action=0`; at `action=1`,
   if the Euclidean distance exceeds ~80 px it is a swipe, not a tap → skip.
   A tap drifts < 30 px; a page-turn swipe travels 200+ px.

```javascript
let _multiTouchActive = false;
let _motionX = 0, _motionY = 0;
PluginManager.registerMotionListener(1, {
  onMsg: m => {
    if (m?.toolType !== 1) return;
    if (m?.action === 0) {
      _multiTouchActive = false;
      _motionX = m.x ?? 0; _motionY = m.y ?? 0;
      onDown(); return;
    }
    if (m?.action === 2) {
      if ((m?.pointerCount ?? 1) > 1) _multiTouchActive = true;
      return;
    }
    if (m?.action === 1) {
      const dx = (m.x ?? 0) - _motionX, dy = (m.y ?? 0) - _motionY;
      const isSwipe = _multiTouchActive || (dx*dx + dy*dy) > 80*80;
      _multiTouchActive = false;
      if (isSwipe) return;
      onUp(m.x ?? 0, m.y ?? 0); // safe: single-finger tap only
    }
  },
});
```

Within `onUp`, also guard against single-finger navigation (page changed between
DOWN and UP) by comparing `getCurrentPageNum()` to the value recorded at DOWN.

---

## Motion listener fires after page navigation; `getCurrentPageNum` reflects new page immediately

`PluginManager.registerMotionListener` `ACTION_DOWN` events fire normally
after a page navigation triggered by a native link tap. `getCurrentPageNum()`
called from within that handler returns the **new** page number immediately —
there is no lag between the page changing and the API reflecting it.

The motion listener is active on the destination page without any
re-registration. `toolType` correctly reflects the input type: 1 for finger,
2 for pen. A finger `ACTION_DOWN` fires when the user taps a stroke link —
before the native link jump completes — making it usable as a hook to start
work before navigation lands.

---

## Tight-polling for page arrival without `setTimeout`

Each `await getCurrentPageNum()` is a bridge call that resolves and ticks the
JS runtime, allowing the next loop iteration to proceed without needing
`setTimeout`. This avoids the idle-timer constraint (see *JS timers don't fire
while the plugin is idle*). Observed: ~25 ms per poll, 17 polls over ~430 ms
for a typical page transition.

**Do not call `getElements` concurrently with page navigation.** Running
`pollForPage` (tight-polling `getCurrentPageNum`) in `Promise.all` alongside a
branch that calls `getElements` on the target page causes the SDK element cache
to return the *source* page's elements for the target page — the cache is
corrupted mid-navigation. Observed: `getElements(page=0)` returned page 1's ref
strokes while `pollForPage(0)` was detecting the transition.

Safe pattern — always serialise: wait for page arrival first, then reload, then
read elements:

```typescript
await pollForPage(defPage);
await reloadFile();               // fresh cache for the now-current page
await getElements(defPage, ...);  // safe — navigation settled
```

---

## `generateLassoPreview` — capture a PNG of the active lasso selection

`PluginCommAPI.generateLassoPreview(imagePath: string)` renders the currently
active lasso selection to a PNG file and returns `{success, result: {imagePath,
rect, rotateDegree}}`.

- **Call before `setLassoBoxState(2)`** — the lasso must still be active when
  you call this; dismissing the lasso first produces no output.
- `result.imagePath` is the canonical save path (may differ from the input);
  use it rather than the path you passed in.
- Display the file in a React Native `<Image>` with `source={{uri: 'file://' + result.imagePath}}`.
- If the plugin directory path is needed for `imagePath`, obtain it first with
  `PluginManager.getPluginDirPath()` (returns `string | null | undefined`).
- Wrap in try/catch and degrade gracefully — missing directory or empty
  selection can cause the call to fail.

```typescript
const pluginDir = await PluginManager.getPluginDirPath();
if (!pluginDir) return;
const res: any = await PluginCommAPI.generateLassoPreview(`${pluginDir}/preview_${id}.png`);
if (res?.success && res.result?.imagePath) {
  previewPath = res.result.imagePath;
}
```

---

## `getElements` returns STROKE, TEXT, and GEO elements

`PluginFileAPI.getElements(page, notePath)` returns elements of at least these
types: `STROKE` (0), `TEXT` (500), and `GEO` (700). `LINK` (600) and
`PICTURE` (200) are unconfirmed — do not rely on them appearing until verified
on-device.

Confirmed by: `collapse_expand/iconPageCache.ts` successfully reads TEXT
elements (`.textBox.textRect`) via `getElements`; `symbol_definition/resolve.ts`
(`sweepHLOnPage`) successfully deletes GEO elements tagged SD_HL via
`getElements`.

---

## `recognizeElements` — response shape and latency

`PluginCommAPI.recognizeElements(elements, {width, height})` returns
`{success: boolean, result: string}` where `result` is the recognized text as
a plain string (e.g. `"Et"`). Typical latency for a short handwritten word
(3 strokes, ~200 points total) is ~2.4 s. Pass the elements from
`getLassoElements` directly; the `size` argument is the page dimensions in px
from `PluginFileAPI.getPageSize`.

---

## `reloadFile()` only refreshes the current page's render cache

`reloadFile()` syncs the cached copy from the real file for the **currently
displayed page** only. A cross-page `insertElements` call correctly persists
the element to the real file, but the target page does not re-render until the
user navigates away from it and back (which triggers a fresh cache load for
that page).

Consequence for cross-page operations: if you insert an element on page A
while the user is on page B, `reloadFile()` does not make that element visible
when the user first navigates to page A. It becomes visible on a
*second* visit.

**Workaround**: insert the element cross-page, poll for arrival, then reload:

```typescript
await insertElements(filePath, targetPage, [el]);
await pollForPage(targetPage);
await reloadFile();
```

The insert writes the real file immediately. `pollForPage` detects when the user
has navigated to the target page. `reloadFile()` refreshes that page's cache.
The element is visible on first arrival with no user interaction.

Do **not** run `getElements` on `targetPage` concurrently with `pollForPage` —
the SDK cache returns the wrong page's data during mid-navigation (see *Tight-polling
for page arrival*).

---

## `insertElements` return value is unreliable for stroke links

`insertElements` for a `category = 1` stroke link can return `null` or
`undefined` even when the insert succeeds and the link is visibly rendered on
the page. Do not gate post-insert logic on `insertRes?.success` for stroke
links. Verify success by observing the on-page result (e.g. a
`getElementNumList` diff before and after, or simply inspecting the rendered
page).

---

## `modifyElements` on a stroke link fails if batched with the strokes its `controlTrailNums` references

Modifying a `category = 1` stroke link's `userData` in the *same*
`modifyElements` call as the strokes its own `controlTrailNums` lists fails
with **error 502** ("Invalid element index for the link. Corresponding
element not found. Cannot call the API!"), even though every element in the
batch is a real, currently-existing element (confirmed via a fresh
`getElements` read immediately before the call). Splitting into two separate
`modifyElements` calls — the strokes first, the link on its own right after —
succeeds for both, with no other change needed:

```typescript
await PluginFileAPI.modifyElements(notePath, page, strokeEls); // strokes first
await PluginFileAPI.modifyElements(notePath, page, [linkEl]);  // link alone, after
```

Not confirmed whether this is specific to stroke links referencing elements
also present in the same batch, or a more general "don't batch a link with
its own referenced elements" constraint — treat any `modifyElements` call
that mixes a link with elements its own fields point to as suspect until
proven otherwise, and split defensively.

`replaceElements(notePath, page, elements[])` hits the identical error 502
for the identical reason — confirmed on-device: passing a full page's
element set where a stroke link and the strokes its `controlTrailNums`
covers are both present in the array fails the same way, even when the
link itself isn't one of the elements being changed. Treat this as the
same underlying constraint as above, not a separate one, and split any
`replaceElements` call the same way if it needs to touch both a link and
elements it references.

---

## Stroke re-insertion requires EMR coordinate rescaling

Points drained from an existing stroke via `stroke.points.getRange()` are in
that stroke's EMR coordinate space, whose bounds are `el.maxX` × `el.maxY`.
A newly created element (via `createElement`) is set up in the **page's**
native EMR space, whose bounds are `PointUtils.getRealMaxX(pageSize)` ×
`PointUtils.getRealMaxY(pageSize)`. If these two spaces differ, the points
land at the wrong position when inserted.

Always rescale before writing points to a new element:

```
const pageMaxX = PointUtils.getRealMaxX(pageSize);
const pageMaxY = PointUtils.getRealMaxY(pageSize);
const sx = el.maxX > 0 ? pageMaxX / el.maxX : 1;
const sy = el.maxY > 0 ? pageMaxY / el.maxY : 1;
const rescaled = points.map(p => ({
  x: Math.round(p.x * sx + emrDelta.x),
  y: Math.round(p.y * sy + emrDelta.y),
}));
await newEl.stroke.points.setRange(0, rescaled.length, rescaled);
```

`emrDelta` is `{x: 0, y: 0}` for a same-position re-insert; set it to
translate the stroke to a new position.

**Positioning a stroke at a specific *screen/px* target (not just a
same-space copy) needs the swap-and-flip from `emrPoint2Android`, applied
in reverse.** `emrDelta`/`sx`/`sy` above only handle EMR-space↔EMR-space
rescaling (e.g. copying a stroke as-is, or growing/shrinking it around its
own origin) — they do not by themselves let you place a stroke's rendered
position at a chosen pixel location, because EMR axes are swapped (and one
flipped) relative to screen px, same as the `lassoElements` rect conversion
documented above: EMR-**X** maps to screen **height**, EMR-**Y** maps to
screen **width** (with a `W - value` flip). Concretely, for a bounding box
`{minX, minY, maxX, maxY}` in page-native EMR space (e.g. from
`strokesBoundingBoxEMR`), the edge that lands at screen **top** is
`minX`, and the edge that lands at screen **left** is `maxY`, not `minX`/
`minY` as the naming might suggest:

```
screenTop  = bbox.minX * H / pageMaxX          // no flip
screenLeft = W - bbox.maxY * W / pageMaxY      // flipped; note maxY, not minY
```

To translate a stroke so its rendered bbox lands at a chosen `(desiredTop,
desiredLeft)`, solve the above for the target EMR position and compute
`emrDelta` from that — anchoring off `bbox.minX` for the top and
`bbox.maxY` for the left (mixing up `minY`/`maxY` here silently shifts the
result sideways rather than erroring). Getting this backwards produces
strokes that render in roughly the right *area* but visibly offset — easy
to mistake for an off-by-some-constant tuning issue rather than a swapped
axis.

**Compute `emrDelta` from two converted points, never by converting a bare
delta.** `PointUtils.androidPoint2Emr` is not a linear map through the
origin — it involves an axis flip between Android's and EMR's coordinate
conventions. Converting an Android-space delta `{x: dxPx, y: dyPx}` directly
through it does not yield a proportional EMR delta; it yields a value with a
large spurious offset (in the extreme, a delta of only a few Android pixels
can convert to an EMR value close to the page's EMR maximum), which silently
places the rebuilt stroke off-page — `insertElements` still reports success,
so nothing signals the error. Always convert the two real endpoints
independently and subtract:

```
const emrFrom = PointUtils.androidPoint2Emr({ x: fromX, y: fromY }, pageSize);
const emrTo = PointUtils.androidPoint2Emr({ x: toX, y: toY }, pageSize);
const emrDelta = { x: emrTo.x - emrFrom.x, y: emrTo.y - emrFrom.y };
```

---

## Undo is recorded only for lasso / interactive-pipeline edits

The host's undo stack records edits made through the **lasso / interactive
pipeline** — `lassoElements(rect)` → `deleteLassoElements()`, `insertGeometry()`,
etc. The device Undo reverses these.

Edits made through the **file-level `PluginFileAPI`** — `deleteElements`,
`insertElements`, `replaceElements`, `modifyElements` — are **not** recorded and
cannot be undone from the device.

To make a plugin's edit reversible by the user, route it through the lasso
pipeline. There is no plugin-facing undo API; this is the only lever. (A delete
of arbitrary elements becomes undoable by selecting them with `lassoElements`
and calling `deleteLassoElements` — subject to the Manta persistence caveat
above.)

---

## `lassoElements(rect)`: coordinate space and selection semantics

`lassoElements({left, top, right, bottom})` opens a programmatic lasso over a
rectangle.

- **Coordinates are integer Android/screen pixels.** Non-integer values fail with
  **error 107** ("lassoElements.left must be an integer"). Stroke points are in
  EMR space, so convert and round outward to integers. The conversion **swaps and
  flips axes** (a rotation, not just a scale), so convert the bbox corners and
  rebuild left/top/right/bottom from their min/max — do not feed EMR coordinates
  directly.
- **Do not trust `PointUtils.emrPoint2Android` blindly for the scale.** It derives
  the EMR maximum from `pageSize` via a hard-coded per-model table, which can be
  **wrong** when a device's real EMR range differs from the reported `pageSize`
  (e.g. `pageSize` 1404×1872 but the page's actual EMR max is ~20967×15725). The
  result is a rect scaled ~0.75× and shifted off the target, selecting nothing.
  An element's own `maxX`/`maxY` fields carry the page's **true** EMR max — scale
  by those instead: `mtX = maxX/(pageSize.height-1)`, `mtY = maxY/(pageSize.width-1)`,
  then `screen = { x: pageSize.width-1 - emr.y/mtY, y: emr.x/mtX }`.
- **Selection is "fully inside" only.** A stroke is selected only if it lies
  entirely within the rectangle; a stroke that merely overlaps the rect edge is
  not selected. To erase strokes a small mark crosses, lasso the **union
  bounding box** of those strokes (which then also catches any unrelated stroke
  fully inside that box).
- **Just-drawn strokes are selectable** — a lasso (e.g. full-page) selects
  strokes the user drew moments earlier, without a save first. Confirm a
  selection actually landed with `getLassoElements` before
  `deleteLassoElements`; an empty selection makes `deleteLassoElements` fail with
  **error 904** ("No lasso action has been performed").
- **Unreliable in landscape split mode** — see *Orientation and landscape
  (split-page) mode* below; can hang indefinitely for some rectangles.

---

## `reloadFile` discards unsaved strokes; `insertElements` does not round-trip

Extending the cached-copy behavior above:

- User strokes drawn into the open note live in the **cached copy** until a save.
  `reloadFile` reloads cache←real, so calling it after a file-level write
  **discards any unsaved (cache-only) strokes** — the user's recent writing
  vanishes. Combined with file writes being non-undoable, file-level mutation of
  the open note is hazardous; prefer the lasso pipeline.
- `insertElements` does **not** faithfully round-trip an element read back from
  `getElements`: re-inserting it places the stroke at a **shifted** position. Do
  not rely on delete-then-reinsert to restore an element unchanged.

---

## Orientation and landscape (split-page) mode

- **`NativePluginManager.getOrientation()`** (undocumented; cast to `any` to
  call it) returns the current device orientation as a number: `0`/`2` for the
  portrait orientations (0°/180°), `1`/`3` for the landscape orientations
  (90°/270°). Use it to branch behavior by orientation.
- In landscape the device does **not** show the whole page rotated; it shows a
  **split half-page** (the `*_UD` / `*_LR` rotation types in
  `PointUtils.ROTATION_*`). `PluginFileAPI.getPageSize` returns the **same**
  portrait dimensions (e.g. 1404×1872) in both orientations, but the page's real
  EMR maximum differs per rotation — substantially larger in a split mode (the
  commented `PointUtils.getRealMaxX(machine, rotation)` table lists the values,
  e.g. A5X2 `ROTATION_90_UD` ≈ 28854×21632 vs portrait ≈ 21632×16224).
- **The EMR↔screen converters do not support split modes.**
  `PointUtils.emrPoint2Android` / `androidPoint2Emr` derive the EMR max from
  `getRealMaxX(pageSize)`, which only has cases for portrait and full-landscape
  page sizes and throws on split sizes. `getPageRotationType` is not implemented
  (the wrapper is commented out and absent from the native module). There is no
  exposed way to query which half is currently visible (scroll position).
- **The lasso pipeline is unreliable in landscape split mode.** A rectangle in
  the reported page coordinate space does not map to the visible content the way
  it does in portrait (the relationship is not a simple invertible transform),
  and `lassoElements` can **hang and never resolve** for some rectangles in this
  mode, freezing the plugin. Treat programmatic lasso (and therefore the undoable
  delete path) as **portrait-only**: gate on `getOrientation()` and skip in
  landscape rather than risk a hang.

---

## PEN_UP element identity

The `PEN_UP` payload's element carries a `numInPage`, but it is a
**session/monotonic counter**, not a page index, and does **not** reliably match
the page's `getElementNumList` (which reflects persisted elements). Use the
uuid-keyed accessors for the stroke's data; do not assume the PEN_UP `numInPage`
addresses the element in file-level calls.

---

## `textBox.textRect` (and likely other element rects) must be integers

`insertElements` validates a TEXT element's `textBox.textRect.{left,top,right,
bottom}` as strict integers — a fractional value (e.g. from averaging two
coordinates: `(a + b) / 2`) is rejected with **error 107** ("...must be an
integer"), naming the exact offending field. The whole batch passed to that
`insertElements` call fails atomically; nothing in the batch is committed, not
just the offending element. Always `Math.round()` any computed rect coordinate
before use. Not verified whether the same constraint applies to GEO polygon
points or other geometry fields — treat any computed (non-integer-source)
coordinate passed to `insertElements` as suspect until proven otherwise.

---

## GEO element `geometry.penWidth` has a minimum of 100

`insertElements` rejects a GEO element (`GEO_polygon`, at least — not
verified for other geometry types) whose `geometry.penWidth` is below 100,
with **error 107** ("...penWidth must be >= 100"), same atomic-batch-failure
behavior as above. A thin decorative line still needs `penWidth: 100` at
minimum; there is no thinner option.

---

## `showPluginView()`'s return value doesn't guarantee a visible refresh — but the underlying render race is fixable

`PluginManager.showPluginView()` can return `{success: true}` while the
resulting view never actually becomes visible — confirmed via three
separate, individually-correlated device runs, where the call reported
success every time regardless of whether the user visually saw the view.
No JS-detectable signal distinguishes the two cases from the return value
alone; do not gate logic on it. Same family of issue as `insertElements`'s
unreliable return value for stroke links — success here means "the host
accepted the call," not "the user can see it."

This was initially (wrongly) written off as an unfixable e-ink hardware
limitation. It isn't: if `showPluginView()` is called right after a state
update that changes what the view renders (e.g. a `showBusy()`-style
flag), React's render from that update is not guaranteed to have
committed/painted before the reveal — the native view can be shown
holding stale (pre-update) content, and nothing then forces a second
paint.

A double `requestAnimationFrame` wait
(`await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
before `showPluginView()` is the standard RN technique for "wait until the
next frame has committed," and was tried as the fix here. **Use it with
caution, or avoid it**: `requestAnimationFrame` doesn't fire while the
plugin is idle (see *JS timers — and `requestAnimationFrame` — don't fire
while the plugin is idle*, above), so this wait can hang indefinitely if
nothing pumps the runtime again — confirmed on-device, a 96.9-second
stall in one real case, which then let a second operation start
concurrently with the first once it finally resumed. Follow-up testing
across four call sites in one plugin found the double-rAF wait wasn't
actually necessary at any of them once removed outright — in every case
there was enough real async work between the state update and its
eventual render (or, at one call site, a reordering that moved the state
update earlier) to let React paint the update on its own, without an
explicit wait. **Prefer restructuring the call sequence so genuine
subsequent async work (however small) sits between the state update and
`showPluginView()`, rather than an explicit rAF wait** — and if a wait is
still used, bound it with a real timeout so it can never hang
indefinitely.

---

## `NativeUIUtils.showRattaDialog`'s return value

`showRattaDialog(tip, leftBtnText, rightBtnText, isSuccess): Promise<boolean>`
is undocumented on which button maps to which boolean. Confirmed on-device:
the **right** button (`rightBtnText`) resolves `true`; the **left** button
(`leftBtnText`) resolves `false`. `isSuccess` did not visibly change dialog
behavior in this test — likely purely cosmetic (icon/styling).

---

## Positioning a plugin-view React element to match note content: page coordinates are physical px, RN styles are dp

Note-rendering coordinates — `PluginFileAPI.getPageSize()`'s result,
`PointUtils.getRealMaxX/Y`, and anything derived from them (e.g.
`emrBboxToScreenRect`'s output, already used elsewhere for GEO element
placement and tap hit-testing) — are in **raw physical pixels**, matching
the note's own rendering bitmap (confirmed via `NotePresenter`'s own
logcat output reporting the same `bitmapWidth`/`bitmapHeight` as
`getPageSize()`).

React Native `View` styles (`left`/`top`/`width`/`height`, and RN's own
`Dimensions.get('window'|'screen')`) are in **density-independent
pixels**. On the device tested, `getPageSize()` returned `1404x1872`
while `Dimensions.get('window')` returned `~994x1325` for the same
screen — a ratio of ~1.4125, matching `PixelRatio.get()`.

Feeding a physical-pixel rect straight into a React `View`'s absolute
position/size style renders it shifted down-right and oversized (each
value ends up ~1.4x too large, compounding into both a translation and
a scale error simultaneously — deceptively easy to mistake for a
coordinate-origin/inset bug rather than a units bug). Fix: divide every
physical-pixel value by `PixelRatio.get()` before handing it to a
React Native style. Every other on-screen positioning task in this
plugin either goes through native element placement (already in
physical px, correct as-is) or centers itself (`justifyContent:
'center'`, sidesteps the issue) — this conversion is only needed when a
React element must align with a *specific* note-content location.

---

## The plugin's JS side appears to freeze when the host activity loses foreground focus — and its console output is lost, not just delayed

Observed while debugging a tap that gets physically intercepted by a
native UI element (e.g. one sitting on top of the note, causing the OS
to switch to a different app/activity instead of keeping the note
focused): `adb logcat` shows the touch event reaching the plugin
(`PluginManager: dispatchTouchEvent` → `sendData2RN`) and the host
activity (`NoteInsidePagesActivity`) pausing roughly 100-300ms later.
Across two separate repros of this exact scenario, **zero** JS-side
`console.log`/`console.warn`/`console.error` output appeared in logcat
for the in-flight code — not immediately, not after the host activity
resumed, not even several minutes later. This held even for older,
unrelated, unconditional log lines already present elsewhere in the
same plugin's code (e.g. a permanent diagnostic tag on an established
code path), ruling out "this particular log call has a bug" — the
absence is total for whatever was running at interception time.

- Do not assume a missing log line means the corresponding code never
  ran, when the trigger involves the host losing foreground focus
  shortly after invoking the plugin. It may have started executing and
  then been frozen mid-flight (any `await`ed native call left
  unresolved), with its output never flushed to logcat at all — not
  merely delayed.
- Practical consequence for debugging this class of bug: don't rely on
  logcat to confirm which code path fired. Prefer confirming via
  observable on-device behavior (does the expected UI change appear,
  does note content actually change) instead, when the interaction
  under test can plausibly background the host.
