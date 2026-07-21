# Feedback for Ratta (r/Supernote_dev)

Terse, paste-ready notes for the plugin-preview thread. Two formats only — a
one-line doc request, or a bug as numbered repro steps + `expected:` / `observed:`.

---

doc of `PluginFileAPI.getElements` is unclear on which element types are returned. Proposal: document the full set. Confirmed so far: STROKE (0), TEXT (500), and GEO (700) all appear in the result. LINK (600) and PICTURE (200) are unconfirmed either way.

doc of undo behavior is missing, here is a proposal: document which plugin edits the device Undo can reverse. In practice lasso-pipeline edits (lassoElements/deleteLassoElements/insertGeometry) are undoable while file-level PluginFileAPI writes (deleteElements/insertElements/replaceElements) are not. Please confirm and document this.

doc of `PointUtils.emrPoint2Android` is unclear, here is a proposal: state which EMR maximum it uses and how it relates to `getPageSize`. On our device `getPageSize` returns 1404x1872 but the page's actual EMR max (element.maxX/maxY) is ~20967x15725, so `emrPoint2Android` scales wrong and the converted point lands ~0.75x off. Document the correct EMR max source (element maxX/maxY?) for screen conversion.

doc of `PointUtils.androidPoint2Emr` is unclear, here is a proposal: document that it is not a linear map through the origin (it involves an axis flip between Android's and EMR's coordinate conventions), so converting an Android-space delta directly through it does not yield a proportional EMR delta — the correct pattern (convert both endpoints, then subtract) should be stated explicitly, since the wrong pattern fails silently (`insertElements` still reports success with the geometry placed off-page).

doc of `getLassoElements` is unclear, here is a proposal: state that element uuid (and numInPage) from `getLassoElements` are not guaranteed to match the same stroke's uuid/numInPage from `getElements`, so they can't be used to correlate selections across the two APIs.

doc of landscape/split coordinate handling is missing, here is a proposal: expose `getPageRotationType` (currently stubbed) and make `emrPoint2Android` / `getRealMaxX` support the split rotation types (`ROTATION_90_UD` etc.), plus a way to query the currently-visible half. Today `getPageSize` is unchanged in landscape, the real EMR max differs per rotation, and the converters throw on split page sizes, so plugins cannot map EMR↔screen in landscape at all.

doc/API for the physical side button is missing, here is a proposal: expose an `EventType` (or similar) for the device's physical side button press/release/held state. Today `EventType` only has `PEN_UP`, `IMPORT_STICKER`, and `MOTION_EVENT` — none of which observe the hardware side button — so a plugin cannot gate any behavior on it being held.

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

Bug: `getNoteSystemTemplates`'s returned `vUri`/`hUri` do not work as the `template` param for `insertNotePage`.
1. Call `PluginCommAPI.getNoteSystemTemplates()`, take any entry's `vUri` (e.g. `android.resource://com.symbol_definition/drawable/style_white`).
2. Call `PluginFileAPI.insertNotePage({notePath, page, template: vUri})`.
expected: the page is inserted using that template.
observed: fails with error 802 ("Background template file does not exist!"). The authority in the returned URI (`com.symbol_definition`) does not match the calling plugin's package id or the host app's, so it never resolves to a real resource. Using the same entry's bare `name` field (e.g. `"style_white"`) as `template` works correctly.

Bug: `PluginManager.showPluginView()` reports success but the view doesn't always visibly refresh on an e-ink display.
1. From a plugin, call `showPluginView()` to display a busy/progress overlay for the duration of an otherwise-silent operation (nothing else updates the screen while it runs).
2. Do this as the first plugin action right after the note's content just changed (fresh plugin install, or a page deleted by hand).
expected: the overlay is visible for the whole operation, matching the call's reported success.
observed: intermittently, nothing appears on screen even though `showPluginView()` returns `{success: true}` — confirmed across three separate, individually-correlated runs. Subsequent calls in the same session (without an intervening note-content change) reliably show. No return value or other JS-visible signal distinguishes the two cases.
