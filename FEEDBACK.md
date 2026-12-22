# Feedback for Ratta (r/Supernote_dev)

---

With sn-plugin-lib 0.2.3 on Chauvet 2.27.42 (A5X), the PEN_UP event still delivers stroke points in EMR coordinates, while `getElements` returns the very same stroke in Android pixels. A plugin that compares the stroke just drawn with what's already on the page now gets two coordinate systems that don't line up. Mine (erase-by-scribble) simply stops working, so I'm staying on 0.1.65 for now.

Proposal: deliver PEN_UP payload points in Android pixels too for plugins on the new lib, consistent with the rest of the API.

---

doc/API request: `NativeUIUtils.showRattaDialog` takes no title, so every plugin's dialog shows the same generic "Prompt" and users can't tell which plugin is asking. Proposal: add an optional title parameter.

doc of `PluginFileAPI.getElements` is unclear on which element types are returned. Proposal: document the full set. Confirmed so far: STROKE (0), TEXT (500), and GEO (700) all appear in the result. LINK (600) and PICTURE (200) are unconfirmed either way.

doc of undo behavior is missing, here is a proposal: document which plugin edits the device Undo can reverse. In practice lasso-pipeline edits (lassoElements/deleteLassoElements/insertGeometry) are undoable while file-level PluginFileAPI writes (deleteElements/insertElements/replaceElements) are not. Please confirm and document this.

doc of `PointUtils.emrPoint2Android` is unclear, here is a proposal: state which EMR maximum it uses and how it relates to `getPageSize`. On our device `getPageSize` returns 1404x1872 but the page's actual EMR max (element.maxX/maxY) is ~20967x15725, so `emrPoint2Android` scales wrong and the converted point lands ~0.75x off. Document the correct EMR max source (element maxX/maxY?) for screen conversion.

doc of `PointUtils.androidPoint2Emr` is unclear, here is a proposal: document that it is not a linear map through the origin (it involves an axis flip between Android's and EMR's coordinate conventions), so converting an Android-space delta directly through it does not yield a proportional EMR delta — the correct pattern (convert both endpoints, then subtract) should be stated explicitly, since the wrong pattern fails silently (`insertElements` still reports success with the geometry placed off-page).

doc of `getLassoElements` is unclear, here is a proposal: state that element uuid (and numInPage) from `getLassoElements` are not guaranteed to match the same stroke's uuid/numInPage from `getElements`, so they can't be used to correlate selections across the two APIs.

doc of landscape/split coordinate handling is missing, here is a proposal: expose `getPageRotationType` (currently stubbed) and make `emrPoint2Android` / `getRealMaxX` support the split rotation types (`ROTATION_90_UD` etc.), plus a way to query the currently-visible half. Today `getPageSize` is unchanged in landscape, the real EMR max differs per rotation, and the converters throw on split page sizes, so plugins cannot map EMR↔screen in landscape at all.

doc/API for the physical side button is missing, here is a proposal: expose an `EventType` (or similar) for the device's physical side button press/release/held state. Today `EventType` only has `PEN_UP`, `IMPORT_STICKER`, and `MOTION_EVENT` — none of which observe the hardware side button — so a plugin cannot gate any behavior on it being held.

Currently `registerMotionListener` forwards every single touch on screen — included toolbar, sidebar, menus — not just note content. The problem is that my plugins catch those touches as well but have no means to know that those touch events are not landing on the note itself. Then I start some code that does stuff assuming we're on the note but it fails in a way we can't control (typically navigating to another app or another note).

Proposal: add an opt-in scope to `registerMotionListener`, e.g. `{noteContentOnly: true}`, to receive only touches on the note itself.

---

Bug: calling `getElements` while a two-finger swipe gesture is in progress crashes the note app (`std::out_of_range` SIGABRT on the Binder thread, `pc 0x0d1cc0` in `libc++_shared.so`).

1. User is on page N of a note.
2. User begins a two-finger swipe to navigate to page N+1.
3. Plugin calls `getElements(page=N, notePath)` on finger-down (action=0), before the gesture completes.
4. expected: `getElements` returns normally or blocks until the gesture settles.
5. observed: `std::out_of_range` SIGABRT in the note app; app restarts. Reproducible across page creation, note re-open after crash, and mid-swipe scenarios. Calling `getElements` on finger-up (action=1) instead is safe.

Bug: `getElements(page, notePath)` returns a different page's elements when called while the host app is mid-navigation to `page`.

1. Note has page 0 (def strokes) and page 1 (ref strokes). User is on page 1.
2. User taps a stroke link; host begins navigating to page 0.
3. Plugin calls `getCurrentPageNum()` in a tight loop concurrently with a call to `getElements(page=0, notePath)`.
4. expected: `getElements(page=0)` returns page 0's elements (def strokes).
5. observed: `getElements(page=0)` returns page 1's elements (ref strokes) while navigation is in flight. The element cache for page 0 is poisoned with page 1's data until a `reloadFile()` is issued after navigation settles.

Bug: `modifyElements` and `replaceElements` both fail with error 502 ("Invalid element index for the link. Corresponding element not found.") when a stroke link (`category = 1`) and the strokes its own `controlTrailNums` lists are both present in the same call — even when every element in the batch genuinely exists (confirmed via a fresh `getElements` immediately before) and even when the link itself isn't one of the elements being changed.
1. `getElements` a page containing a stroke link and the strokes it covers.
2. Call `modifyElements` (or `replaceElements`) with an array containing both the link and its covered strokes.
expected: the call succeeds, updating whichever elements were actually meant to change.
observed: fails with error 502. Splitting into two calls (strokes first, link alone right after) succeeds for both with no other change needed.

Bug: `insertElements` does not preserve an element's position on re-insert.
1. `getElements` on a page, keep one stroke element.
2. `insertElements` that same element back into the page.
3. `reloadFile` and view the page.
expected: the stroke is re-inserted at its original position.
observed: the stroke is re-inserted shifted to a different position.

Bug: `deleteLassoElements` reports success but does not persist the deletion on some firmwares/devices (reported on Manta and at least one other device; works on A5X and Nomad).
1. From a plugin, `lassoElements` over a rect that selects one or more strokes.
2. `getLassoElements` confirms a non-empty selection.
3. `deleteLassoElements` — returns `success: true`.
expected: the selected strokes are deleted and stay deleted.
observed: the strokes briefly disappear, then the page re-renders them; nothing is actually removed. Independent of whether `setLassoBoxState(2)` is called afterward.

Bug: `lassoElements` never returns (hangs the plugin) for some rectangles when the page is in a landscape split orientation.
1. Rotate the device to landscape so the page shows a split half-page (`getOrientation` returns 1 or 3).
2. From a plugin, call `lassoElements` with an integer rect in the lower region of the page coordinate space, e.g. `{ left: 720, top: 1620, right: 1080, bottom: 1871 }` on a 1404x1872 page.
3. `await` the result.
expected: the promise resolves (selection made, or empty selection).
observed: the call never returns; the plugin hangs (no `getLassoElements`/`setLassoBoxState` afterwards possible).

Bug: `reloadFile` after a file-level write discards unsaved strokes.
1. Draw a few strokes by hand (do not save).
2. From a plugin, call `deleteElements` (or any `PluginFileAPI` write) on the page.
3. Call `reloadFile`.
expected: only the targeted element changes; the hand-drawn strokes remain.
observed: all unsaved hand-drawn strokes disappear (cache is overwritten from the real file, which never received them).

Bug: after reinstalling a plugin (e.g. pushing an updated `.snplg` while the plugin manager's "already installed" prompt briefly shows Settings), the plugin host's notion of the current foreground client binder gets stuck pointing at `com.ratta.settings` indefinitely, even after the user returns to and keeps using the Notes app normally.
1. Push an updated `.snplg` for an already-installed plugin to the device (or otherwise trigger the "System plugin already exists" install-manager flow), which briefly foregrounds `com.ratta.settings/com.ratta.settings.SettingsActivity`.
2. Return to the Notes app and confirm it resumes normally (`NoteInsidePagesActivity: onResume: previousForegroundApp: com.ratta.settings` is logged correctly).
3. From the plugin, call any `PluginCommAPI`/`PluginFileAPI` method that resolves the current client (e.g. `getCurrentFilePath`).
expected: the call resolves against the Notes app's client, since that is the actual foreground app.
observed: `PluginManager: toTopClientBinder` keeps logging `clientBinder:com.ratta.settings/com.ratta.supernote.pluginclient.PluginClientService` — the host never re-resolves the top client to the Notes app. Every subsequent plugin call fails to bind (`PluginClientBinder: requestClient binder:null==false`) and silently hangs; the plugin appears to do nothing when its button is pressed. Persists even after force-stopping the Notes app and reopening it — only clears after force-stopping the plugin host process itself (`com.ratta.supernote.pluginhost`), which is not something an end user can do without ADB.

Bug: `getElements(page, notePath)` returns error 1207 ("The page does not exist. Cannot call the API!") for a page that demonstrably still exists and is visible in the UI, on a note that has been through many `removeNotePage`/`insertNotePage` cycles over a long session.
1. Repeatedly regenerate a report-style page over a long session: append a page at the note's end, later remove it, append a new one at the new end — dozens of cycles across several hours.
2. Call `getElements(page, notePath)` for a page well within the note's real, currently-displayed range (confirmed by manually navigating to it and seeing its content/blank state).
expected: `getElements` succeeds (an empty result if the page is blank).
observed: fails with `{code: 1207, message: "The page does not exist. Cannot call the API!"}` — repeatedly and deterministically across many separate calls spanning several minutes, not a one-off race. Suggests the host's internal page-count/index bookkeeping can desync from the note's real page count under sustained page insert/remove churn.

Bug: `getNoteSystemTemplates`'s returned `vUri`/`hUri` do not work as the `template` param for `insertNotePage`.
1. Call `PluginCommAPI.getNoteSystemTemplates()`, take any entry's `vUri` (e.g. `android.resource://com.symbol_definition/drawable/style_white`).
2. Call `PluginFileAPI.insertNotePage({notePath, page, template: vUri})`.
expected: the page is inserted using that template.
observed: fails with error 802 ("Background template file does not exist!"). The authority in the returned URI (`com.symbol_definition`) does not match the calling plugin's package id or the host app's, so it never resolves to a real resource. Using the same entry's bare `name` field (e.g. `"style_white"`) as `template` works correctly.

Bug: two `PluginManager.showPluginView()`/`closePluginView()` cycles landing close together in time (e.g. two different plugin operations both triggered off one overlapping tap) can permanently break ink/touch input in the Notes app afterward.
1. Trigger two separate plugin view show/close cycles in quick succession — e.g. a native plugin button and the plugin's own motion listener both reacting to one tap that physically overlaps both.
2. Let both cycles complete (sequentially or concurrently) and return to normal note interaction.
expected: ink input continues working normally.
observed: `Got DOWN touch before receiving UP or CANCEL from last gesture` appears in logcat shortly after, and ink can no longer be drawn on the note at all — other UI (e.g. the toolbar) stays responsive. Only recovers after deactivating/reinstalling the plugin.

Bug: `GEO_polygon` geometry elements are lasso-selectable across their entire bounding box, regardless of how little of that box is actually painted ink — a thin rectangle outline can be swept into a selection by lassoing anywhere inside it, not just by touching the drawn line itself. `STROKE` elements don't have this problem.
1. Insert a `GEO_polygon` rectangle outline (thin `penWidth`) around some area, with real content (e.g. hand-drawn strokes) inside it.
2. Lasso a small piece of that real content, drawn well inside the rectangle, without the lasso touching the rectangle's own outline.
expected: only the real content gets selected.
observed: the entire `GEO_polygon` rectangle is swept into the selection too — reproducible for a lasso drawn anywhere inside the rectangle's bounding box, regardless of distance from the actual outline. Rebuilding the same closed-rectangle shape as a `STROKE` instead of a `GEO_polygon` does not have this problem — a lasso only picks up what it actually crosses/encloses.

---

doc of `PluginManager.requestPermission` is missing a hard prerequisite: it throws `PluginException: This permission has not been declared.` unless the same permission name is also listed in `PluginConfig.json`'s `uses-permissions` array. This is only documented on the website (plugin-base/permission page), not in the SDK's own in-editor type comments for `hasPermission`/`requestPermission` — which is exactly where a developer looks first. Proposal: put the `uses-permissions` requirement directly in those two methods' own doc comments.

`hasPermission`/`requestPermission`'s own type comments list only `"plugin.permission.FILE:WRITE"`, `"plugin.permission.FILE:DELETE"`, and `"plugin.permission.INTERNET"` as supported permission names — `FILE:READ` is missing from that list, even though it's a real, required permission (`PluginFileAPI` reads fail with error 1503 without it). Proposal: add `FILE:READ` to both methods' doc comments.

doc of `PluginManager.requestPermission`: say what it returns when the permission was previously removed and the dialog sends the user to Settings — observed: `0`, as soon as the dialog closes, before the user has done anything in Settings, so it's indistinguishable from Cancel.

---

Bug: `PluginCommAPI.reloadFile()` can hang forever — the returned promise never resolves, not even after several minutes, and never throws or times out on its own.

1. Perform a file-level write on the open note (e.g. `insertElements` then `deleteElements`).
2. Call `PluginCommAPI.reloadFile()` right after.
expected: the call resolves, success or error, within a short time — as it does the vast majority of the time.
observed: occasionally the call never resolves at all. Confirmed with a log line placed immediately after the call (unconditional, fires on success or failure): it never printed, even minutes later, while every other log line up to and including the call itself printed normally. Since this call is typically the last step of a plugin operation, a caller awaiting it before dismissing its own "working" UI gets stuck with no way to detect or recover from the hang itself.

---

Bug: `PluginCommAPI.batchUpdatePageElements`'s delete component doesn't actually delete anything, even for a single valid, currently-existing element — while the call still reports `{success: true, result: true}`, and the insert component in the same call works correctly.

1. Lasso an existing, untagged stroke/element on a note page; note its `numInPage` (e.g. `1`).
2. Call `PluginCommAPI.batchUpdatePageElements([1], [someNewElement], page)` — a single valid delete target, no bogus entries, one element to insert.
3. `getElements` the page again.
expected: element `1` is gone, and `someNewElement` is present.
observed: element `1` is still present (delete silently did nothing) — confirmed both with and without an additional bogus/nonexistent delete target mixed into the same `deleteNumList`. `someNewElement` was inserted correctly in the clean (no-bogus) case, but also silently failed to appear when a bogus entry was present in the same call — i.e. one bad `deleteNumList` entry can also suppress the insert half of the same call, not just other deletes.

---

Bug: `PluginFileAPI.deleteElements` and `PluginFileAPI.modifyElements` can both report `{success: true}` without the change actually landing, even for a single, ordinary, non-batch target.

1. `deleteElements`: call it with several valid, currently-existing `numInPage` targets on the same page in one call.
2. `getElements` the page again.
expected: all the targeted elements are gone.
observed: some targeted elements are deleted, others silently remain — the call still reports `{success: true}`. Retrying the delete for just the survivors, immediately after, works.

3. `modifyElements`: call it with a single existing element, changing only its `userData` (e.g. flipping a JSON flag inside it).
4. `getElement` that same element back.
expected: the element's `userData` reflects the change.
observed: `userData` is unchanged — the call reported `{success: true}` regardless. Retrying the same `modifyElements` call, immediately after, sometimes succeeds on the 2nd or 3rd attempt.

---

Bug: `PluginFileAPI.insertElements` can silently insert nothing at all when called immediately after this same plugin's own `PluginFileAPI.deleteElements` on the same page — reports `{success: true}`, but a re-read finds none of the new elements, by raw count, not just a tag/filter mismatch.

1. `deleteElements` a batch of existing elements on a page.
2. Immediately (same synchronous sequence, no user input in between) `insertElements` a new batch of elements on that same page.
3. `getElements` the page again.
expected: the deleted elements are gone, the new ones are present.
observed: the deleted elements are gone, but none of the new elements are present — `insertElements` reported success regardless. Adding a `PluginNoteAPI.saveCurrentNote()` call between the delete and the insert reliably fixes it.

---

Bug: `PluginCommAPI.reloadFile()` can resolve `{success: true}` without refreshing anything, so a write made just before it is still missing from the next read.

1. `insertElements` an element on the open page.
2. `reloadFile()`; it resolves `{success: true}`.
3. `getElements` the page.
expected: the inserted element is in the result.
observed: sometimes it isn't. Reading again after another `reloadFile()` finds it. The note app logs `reloadCurrentNotePage isLoadCurrentLayersRunning return`, meaning it skipped the reload because a layer load was already in progress.

Question: after `showPluginView()`, the notes app blocks the pen under the plugin (logcat `onPluginState state:1`), but as soon as the host logs `PluginRootView: content detected, lock full-window touch` it switches to `state:2`/`state:0` and the pen writes on the page again, under a full-screen, non-pass-through plugin view. Is that intended? If `state:2` is a "pen stays live around the plugin" mode, it'd be great for floating panels — how does a plugin choose it, or opt out of it for modal pop-ups?

---

Doc request: `insertElements` error 513 ("strokes already occupied by another link or title") — please document that a stroke can belong to only one link, and how to replace a link in place.

---

Bug: `insertElements` with several stroke links fails the whole batch with 502 ("Invalid element index for the link. Corresponding element not found") when only one of them is invalid — here, a link over strokes lying entirely outside the page.

1. On a page, have 3 references' strokes inside the page and 1 reference's strokes entirely beyond its right edge.
2. `insertElements` the 4 stroke links in one call.
expected: the 3 valid links are inserted; the off-page one is refused with an error that says why.
observed: none is inserted; one 502 "element not found" for the whole batch, although every referenced element exists.

---

Bug: `lassoElements(rect)` sometimes skips a stroke whose ink lies well inside the rect, because the host keeps a box for that stroke that's wider than its ink.

1. Take a handwritten stroke, build a copy with `createElement` + its points, `insertElements` it, and delete the original. (Happens for some copies, not all.)
2. `saveCurrentNote()` and `reloadFile()`.
3. `lassoElements` a rect that contains every point of the copy with ~17 px to spare.
expected: the copy is selected.
observed: not selected. Its `recognizeResult` box ends ~35 px further right than its points; it stays that way after save + reload.

---

Doc request: `canHandwrite()` — is it meant to read false while the sidebar's plugin list is open? It reads false for some taps on a plugin-list button and true for most, so a plugin can't use it to ignore those taps.

---

Bug: saving with a lasso open renumbers the lassoed elements even though nothing was moved.

1. Lasso some strokes and a text box (no drag).
2. Plugin calls `setLassoBoxState(2)`, then `saveCurrentNote()`.
3. Plugin calls `getElements` on the page.
4. expected: the lassoed elements keep their `numInPage` and position.
5. observed: sometimes (host logs `shifted true`) they come back under new `numInPage`s, about 1 px off, and the next `insertElements` reuses the old numbers.

---

Bug: two plugins calling `getElements` on the same page at the same moment can lose one read, reported as success with an empty page.

1. Install two plugins that both call `getElements` on the current page when a finger lifts.
2. Tap the page a few times.
expected: both get the page's elements.
observed: sometimes one gets `success: true` with `[]`. Both responses name the same `plugin_temp/trails_temp.dat`; the first load deletes it, and the host logs `FileNotFoundException` for the second.

---

Bug: the Note app crashes when a link's note was renamed and the page changes during the link lookup.

1. Make a stroke link on page 3 to page 4 of the same note. Rename the note in the file manager and open it.
2. Tap the link; while the tablet is still looking the note up (or, in a copy, while it asks which note to use), a plugin calls `jumpToPage(4)`.
expected: the tablet updates the link on page 3 and jumps.
observed: `NotePresenter.updateLink` reads an empty link from the page now shown and throws a NullPointerException; the Note app closes.
