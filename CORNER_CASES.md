# Corner Cases

Concrete on-device scenarios to verify before every release. Each entry: what
to do and what to expect.

---

## Two-finger swipe during normal use

Open a note with at least two pages. Perform several two-finger swipes to
navigate between pages. Verify that:
- the note app does not crash,
- no SIGABRT tombstone appears in logcat.

Also verify that swiping rapidly (multiple swipes in quick succession) does
not crash.

---

## Page-numbered plugin state survives content relocation

For any plugin that stores a page number pointing at specific tagged
content (not just re-deriving it fresh each time): tag some content, let
the plugin record its page, then relocate it — insert or delete a page
before it, or cut-and-paste it to a different page — by any means, not
just the plugin's own operations. Verify that:
- the plugin's next self-heal/validation pass re-discovers the content at
  its new location instead of concluding it was deleted,
  - and be sure to include cut-and-paste, not just page insert/delete —
    a fix keyed only to page-count changes can miss the paste case.
- if the plugin keeps a separate in-memory cache of derived, page-scoped
  facts (e.g. a hit-test/tap-target cache) alongside its persisted source
  of truth, a successful repair that only updates the persisted data
  without also invalidating the cache leaves stale entries behind — the
  next read through the cache silently disagrees with the just-repaired
  data, which can present as the repair having "no effect" even though it
  genuinely succeeded.
- if recreating/recovering an entity that owns auxiliary tagged content
  elsewhere in the note (not just at the one location currently being
  operated on), check for and clean up that content wherever it actually
  is, not only at the current location — an old physical location left
  unchecked can resurface later if content ever ends up co-located with
  it by unrelated means (e.g. cut/paste).

---

## Landscape mode

Switch the device to landscape orientation, open a note, and run through every
plugin operation. Verify that:
- element positions are correct (coordinate system shifts in landscape),
- any plugin view / overlay renders correctly and is not clipped or misaligned,
- all operations complete without errors.

---

## Pre-mutation page-number adjustments must not be consumed before the mutation runs

For any operation that (a) computes page numbers adjusted for a page
removal/insertion it's *about* to perform (e.g. "everything after page N
shifts down by one"), and (b) also acts on other pages using those
adjusted numbers (inserting a marker, following a link, reading content):
verify the adjusted numbers are only used *after* the actual
removal/insertion call, not before. Using them earlier silently targets
the wrong real page — whatever is actually there right now gets acted on
instead of the intended page, and the true intended page is never reached.

---

## Self-heal/validation must recognize every tag that proves "not deleted"

For any plugin whose self-heal/validation logic checks for a specific tag
to confirm tagged content still exists: if any workflow can leave a
*different*, secondary tag standing alone as a transient but legitimate
state (e.g. a small marker/annotation tag surviving while the main
content tag it's paired with is temporarily absent mid-edit), verify the
validation logic accepts that secondary tag too. A check keyed to only
the primary tag will conclude the content was deleted and remove it from
persisted state, right in the middle of an otherwise-valid multi-step
user workflow.

---

## Untagged companion elements (links, etc.) can't be found or replaced later

For any plugin that pairs a piece of tagged content with an untagged
"decoration" element the SDK associates only structurally — e.g. a stroke
link tied to specific strokes only via their `numInPage` (`controlTrailNums`),
not by its own `userData` — and that content can later be edited/replaced:
verify the companion element is tagged too (`userData` is a generic field
on every element type, not type-specific) so it can be found and deleted
directly. Without its own tag, an edit that regenerates the tagged content
has no reliable way to find and clean up the old companion element, which
is then left stale/orphaned (e.g. a link end up sized or positioned for
content that no longer exists).

---

## Computed element geometry must survive `insertElements`

For any plugin that computes an element's position/rect from arithmetic on
other coordinates (e.g. a midpoint, an average, a scaled offset) rather than
copying a value straight from the SDK: exercise it with inputs on both sides
of parity (e.g. bounding boxes whose combined dimensions are once even, once
odd). Verify that:
- `insertElements` succeeds in both cases,
- a fractional result isn't silently truncated or rejected — the host
  validates rect fields as strict integers and fails the *entire* batch
  atomically if one is fractional, not just the offending element.

---

## A busy/status overlay shown right after a state change may render stale

For any plugin that toggles its own view (`showPluginView()`) to show
feedback (e.g. "Working…") immediately after changing the state that
view renders from: verify the overlay actually reflects the *new* state
on first reveal, not whatever it last rendered. If `showPluginView()` is
called before the framework's render from that state change has actually
committed/painted, the native view can be revealed holding stale content,
and nothing then forces a second paint — easy to misdiagnose as a
hardware/display limitation when it's really a plain render race.

Also check the reverse ordering mistake: any expensive/slow validation
work placed *before* the state change and reveal leaves that entire wait
with no feedback at all, regardless of the race above. Prefer fixing that
ordering (state change + reveal *before* the slow work) over adding an
explicit wait — the slow work itself then gives the framework ample
opportunity to paint the update, with no extra machinery needed.

**Avoid fixing the race with an explicit `requestAnimationFrame` wait if
you can restructure the ordering instead.** A double-rAF "wait for the
next frame to commit" is a real technique, but `requestAnimationFrame`
doesn't fire while the plugin is idle (see SDK_DOC.md) — if the device
goes idle right after such a wait begins, it can hang far longer than a
frame, and resume only once some *later, unrelated* touch pumps the
runtime again. Verify any such wait is either removed in favor of an
ordering fix, or bounded by a real timeout — an unbounded wait here can
let a stalled operation resume concurrently with whatever the user does
next, corrupting both (confirmed on-device: a stuck go-to-definition
highlight resumed 96.9 seconds late, mid-way through an unrelated
redefine on the same page).

---

## A pen tap on a native dialog button leaves a stray ink mark on the page underneath

For any plugin using a native dialog (`Alert.alert`, `alert()`,
`NativeUIUtils.showRattaDialog`, etc.) on this hardware: the pen's EMR
contact on the dialog's button is seen independently by the note-taking
surface underneath, leaving a stray ink stroke, regardless of the touch
layer correctly dismissing the dialog itself (confirmed on multiple
distinct call sites — B-026, B-036 in the Symbol Definition plugin).
Verify every plugin dialog either:
- is genuinely unavoidable and reported to Ratta as a platform issue
  (see FEEDBACK.md), or
- is replaced with the plugin's own view (`showPluginView()`) so the
  dismiss tap is handled entirely within the plugin's own surface rather
  than a native dialog sitting over the note.

A confirmation/result dialog whose information is already redundant with
a visible on-page change (e.g. an underline appearing) can often be
removed outright instead of replaced — the simplest fix, when it applies.

---

## Screen sleeping mid-operation tears down the plugin's view without notifying it

For any plugin that shows its own view (`showPluginView()`) and can be
mid-operation when the device's screen times out or is manually turned
off: the host tears the plugin's view down on its own
(`PluginApp: closePluginView set GONE`, confirmed in the native log
immediately after `PowerManagerService: Going to sleep`) — with **no
callback or event delivered to the plugin's JS**. Checked: neither
`PluginManager.addPluginLifeListener({onStart, onStop})`'s `onStop` nor
any other observable signal fires for this specific case (confirmed
on-device with a clean, unconfounded test — screen asleep well past any
plausible timeout, `onStop` simply never invoked).

Consequences to verify for any plugin, not just this one:
- Any operation `await`-ing user input at that moment (a picker, a
  confirmation) is orphaned permanently — nothing can ever tap a button
  that's been torn down, so that `await` never resolves. If a busy-guard/
  single-flight lock is held for the duration, it now never releases
  through the plugin's own normal cleanup path either.
- Any native "disable input under my overlay" registration the host set
  up for that view (e.g. suppressing pen strokes so they don't fall
  through to the note) may likewise never get torn down through the
  plugin's own code, since the code path that would do so is the one
  that's now stuck.
- A generic timeout-based self-heal for the lock (e.g. "assume stale
  after N seconds") is not a full fix by itself: verify what happens if a
  *second* operation is then allowed to start while the first is still
  genuinely reachable/resumable — resolving the first's stuck wait (e.g.
  as a cancellation) can let its own leftover code keep running and
  clobber whatever the second operation has since set up, unless the
  first's cleanup checks it hasn't been superseded before touching shared
  state.

Verify: put the plugin into a state where it's showing its own view and
waiting on a tap, sleep the screen, wake it, and confirm the plugin fully
recovers on the next interaction — no permanently stuck busy state, no
disabled input, no silently-clobbered second attempt.

---

## Runtime permission requested but never declared

For any plugin that calls `PluginManager.requestPermission(name)` for a
permission (`plugin.permission.FILE:WRITE`, `FILE:DELETE`, `FILE:READ`,
`INTERNET`) that isn't also listed in its own `PluginConfig.json`'s
`uses-permissions` array: the call throws rather than prompting. Verify
that the plugin doesn't just let that exception propagate into a silent
no-op — especially in a handler that shows no busy indicator/view until
deep inside its own logic, where a thrown error early on can produce
zero visible feedback (looks exactly like the button doing nothing).

Verify: trigger the write/delete-requiring action, confirm a permission
prompt actually appears (or, once granted, that none appears and the
action proceeds), and confirm a declined/failed permission check always
surfaces a clear message to the user rather than silent nothing.

---

## `userData` not returned on element read (Chauvet 2.26.40/3.29.43)

On this firmware, `userData` set via `insertElements` is not returned
by any read path (`PluginFileAPI.getElements`, `getElement`,
`PluginCommAPI.getLassoElements`) — not even reading back the exact
same element immediately after the insert that wrote it, in the same
operation. The key is absent from the returned object entirely, not an
empty string. Confirmed across stroke/text/geo element types. This is
a Ratta-side platform bug, not something plugin code can work around —
any plugin that relies on `userData` to identify or tag its own
elements loses that ability entirely on an affected build. See
SDK_DOC.md for the full pitfall writeup.

Verify: for any plugin whose logic branches on `userData` read back
from the SDK (not just the value it wrote), confirm on-device that the
value round-trips correctly on the target firmware before trusting
that logic — a call that succeeds (`success:true`) is not proof the
data it needed came back intact.

---

## An SDK call can hang forever — no error, no timeout, no native cancellation

For any plugin `await`-ing an SDK call as the last step before dismissing
its own busy/working view (e.g. a final sync/reload call after a batch of
writes): don't assume every SDK call either resolves or rejects in a
bounded time. Some calls can simply never settle — not slow, genuinely
stuck — with nothing on the JS side able to detect or cancel it (`await`
has no cancellation; the promise just never fires). If that call is on
the only path back to closing the plugin's own view, the user is left
staring at a "Working…" card with no built-in way out, even though the
actual work the operation was doing may have already completed
correctly underneath it (confirmed: page content already correct, only
the final sync call itself was stuck).

A user-triggered Cancel escape hatch (see the busy/status overlay corner
case above) mitigates the symptom but isn't a fix — it's still stuck
until the user notices and acts, and can't undo partial work already
committed. The actual fix is a timeout race around any SDK call you
depend on to reach your own cleanup: `Promise.race` it against a
`setTimeout`, and treat a timeout the same as any other failure path
that call already has. Before adding the timeout, also test removing
the call outright where it's only there for a stale reason (e.g. an
older SDK build actually needing it) — the safest fix for a hang is not
calling the hang-prone API at all, where testing confirms it's no longer
needed. Reserve the timeout wrapper for call sites where testing shows
the call is still genuinely required.

Verify: for any terminal or otherwise load-bearing SDK call, confirm
(a) whether removing it changes behavior at all on the current
firmware, and (b) if it's kept, that a timeout guards it so a hang there
degrades to an existing failure path instead of blocking the UI
indefinitely.

---

## A write call's reported success doesn't mean it actually applied — even a single-target one

Don't trust a write call's `success`/`result` as proof the change
actually took effect — confirmed for `deleteElements`, `modifyElements`,
and `batchUpdatePageElements` alike, and not limited to multi-target
batches:
- A delete-plus-insert batch call reported full success while the
  delete silently did nothing (for a single, valid, currently-existing
  target — not a missing/stale one), and the insert worked; a variant
  with one additional bad delete target reported success while *both*
  halves silently did nothing.
- A plain `modifyElements([oneElement])` call updating a single existing
  element's `userData` reported success while the field it set (an
  `isExpanded`-equivalent flag) read back unchanged on a later fetch —
  no batch, no mixed operations, just one ordinary single-element write.
  The consequence compounds: code that trusts the flag then made a
  wrong decision on the next interaction, because the write it thought
  succeeded never happened.

Nothing in any of these responses distinguished the broken case from a
genuinely correct one.

Verify: after any write you depend on for correctness (not just
performance-motivated batches), re-read the affected data and confirm
it actually changed, and retry a few times before giving up — don't
infer correctness from a success flag, especially anywhere a
crash-safety invariant or a later decision depends on precisely what
did or didn't happen. This cost real debugging time exactly because the
first write in a chain (not the last) was the one that silently failed
— the visible symptom showed up one interaction later, looking like an
unrelated bug in whatever ran next.

**When verifying, compare the whole payload, not one field of it.** A
verification that only checks one field (e.g. a status flag inside a
JSON blob written via `userData`) can pass "confirmed" on a write that
changed *other* fields silently failed to apply, if that one checked
field happened not to need changing on this particular call (e.g. it's
already `true` and stays `true`). Compare the full written value (the
whole string, if it's a single string field) against what you just set,
not a value parsed back out of it.

---

## `insertElements` can silently insert nothing, right after this plugin's own `deleteElements` — not a read-timing issue

Distinct from the write-success-lies pattern above: this was a genuine
"nothing landed at all" outcome, confirmed by an immediate raw-count
re-read (not a tag/filter mismatch, not fixed by retrying the read or
adding a `reloadFile()` first). It reproduced specifically for an
`insertElements` call immediately following this same plugin's own
`deleteElements` call on the same page, in the same synchronous
sequence — not after user pen input, which is the scenario this
pattern is usually described for.

Fix: a `PluginNoteAPI.saveCurrentNote()` flush between the delete and
the following insert resolved it. If you have a delete-then-insert
sequence that's exhibiting silent insert failures, try this even if
there's no user-editing step involved — the "let the native side
settle before mutating again" need isn't limited to flushing pending
pen input.

---

## Strokes carrying a different device's coordinate scale

A note can contain strokes whose own `maxX`/`maxY` differs from the
page's (e.g. created elsewhere, or by an earlier plugin build). They
display fine, but anything a plugin positions from them — markers,
highlights, tap targets, previews — must land on the visible ink, not
offset toward a page corner. Worth checking whenever a plugin places
something relative to existing ink.

---

## Pen taps on a plugin pop-up

Tap every control of a plugin pop-up with the **pen** (not just the
finger), with the pen as the active drawing tool — including Cancel/close
buttons and tap-anywhere-to-dismiss overlays. Nothing should be written on
the page underneath. Flows started from a lasso can hide the problem (the
lasso owns the page), so also try ones started from the sidebar.

---

## Ink preview the plugin lassoes itself

For any plugin that captures a preview of ink by lassoing it
programmatically: capture (a) a multi-stroke item whose outermost
strokes are short or thin, and (b) ink written right up against another
element (a text box, a marker the plugin placed). Verify that:
- the preview shows every stroke of the item and nothing else,
- it is never empty, a single dot, or only the neighbouring element,
- also after the plugin has rewritten that ink (e.g. a redefine).

---

## A button press over page content the plugin reacts to

For any plugin that reacts to finger taps on page content: put that
content right under one of the plugin's buttons (sidebar plugin list,
lasso toolbar) and under an item of the tablet's own menus, then press
the button / item with a finger — quickly, and after the menu has been
open a few seconds. Verify only the button acts; the content underneath
doesn't react. Then, with no button involved, tap content that is also a
stroke-link: the plugin's own reaction must still happen alongside the
host's jump.

---

## Copy-pasting tagged content by hand

For any plugin that tags its elements (`userData`) and later finds them by
tag: copy-paste such an element with the device's own copy/paste, on the
same page and on another. The copy carries the identical tag. Verify every
plugin action still treats the two as separate items (each listed, marked,
updated on its own), and that marking or updating one never adds a
duplicate to the other or to itself.

---

## A renamed or copied note has no plugin state yet

For any plugin that keeps state about a note outside the note, keyed by its
file path: rename the note (and separately, copy it) in the file manager,
open it, and use **every** entry point first — finger taps the plugin reacts
to as well as its buttons. Verify that:
- no entry point treats "no state for this note" as "the note's content is
  gone" (no warning marks added, no "deleted" messages, nothing removed),
- the first entry point that does recover the state still leaves every
  other one working afterwards,
- tapping a link made before the rename or copy (the tablet looks the note
  up first, and for a copy asks which note) never closes the Note app.

---

## Another plugin reacting to the same tap

For any plugin that reads the page on a finger tap: enable at least one
other plugin that also reacts to taps, then tap the plugin's tap targets
10 times, some right away and some after the tablet has been idle ~10 s.
Verify every tap does what it should; none is silently ignored.
