# PLAN — CR-001 first version

Design: `/mnt/project-files/spot-links/design-review.md` (approved
2026-12-19). One step at a time; mark each done.

1. [x] **Copy and rename.** Copy symbol-definition's code and build
   files (not its tracking files, BUGS/, CRS/, test-logs/) into this
   folder. Rename TermDefinition / term_definition / termdefinition →
   SpotLinks / spot_links / spotlinks (package.json, app.json,
   PluginConfig.json incl. desc, android package dir, constants LOG).
   `npm install`, `npm test` green (still TermDefinition's tests).
2. [x] **Spike (diagnostic, removed in step 8).** `index.js` registers
   only a temporary "Spike IDs" lasso button that logs, per lassoed
   stroke, `uuid`, `numInPage`, `userData`, and every stroke uuid on the
   page. On the tablet: write a word, lasso → log; copy-paste it, lasso
   both → log; cut-paste it, lasso → log; save, restart, lasso → log.
   Decides REQ-540/550's mechanism (uuids stable + new on paste?).
   **Result (2026-12-19):** uuids are new on every read — unusable.
   `numInPage` survived the restart, stayed put when other strokes on the
   page were cut, and a pasted copy got new numbers. So the ⚓ marker's tag
   records the anchor strokes' numbers; the instance whose numbers match is
   the original. (getElements came back empty in the spike: no FILE:READ
   requested — SDK_DOC §8.)
3. [x] **Trim.** Delete what SPEC.md doesn't need: symbolTable, picker,
   previews, result lists, orphans, recover, rename/assign/usages,
   repair, fileStorage + native SDFileStorage module, Terms toolbar
   button, their tests.
4. [x] **Tags + classify.** `tags.ts`: ANCHOR:<id>, ANCHORMARK:<id>
   (+ uuids if step 2 holds), LINK:<anchorId>. `anchorOperations.classify`
   (REQ-020–130) with unit tests and the one-button structure check,
   failing first.
5. [x] **Create / Redefine anchor.** From `defineAction`/`renameAction`:
   serialize → insert tagged → verify → delete (B-102), ink never moves
   (B-096), ⚓ marker as plugin strokes, right-edge refusal (REQ-220).
6. [x] **Link to anchor / Link there.** In-memory pending link; one-link
   writer from `refLinks` (delete old link first, verify, one per call);
   refusals REQ-440/450 (non-stroke content refused for now).
7. [x] **Follow a link.** Tap path from TermDefinition (hit-test on link
   rect, arrival poll, own jump, fix tapped link's destPage); anchor
   lookup destPage-first then full scan with progress (REQ-610);
   duplicates per step 2; spotlight from `highlightManager`; "no longer
   exists" message.
8. [ ] **Remove the spike**, README.md stub, test cases (Feature step 7).
9. [x] **Fixes from the first tablet check (2026-12-19).** ⚓ text box
   50 → 100 px (glyph was clipped); anchor app icon; underline dot
   ported from TermDefinition (`buildPaddingDotEl`, tag `SL_P:`), reused
   on relink; temporary `[diag]` logs in `tapCache`/`onMotionUp` for the
   missed first tap — remove before commit to main.
10. [x] **Tap the ⚓ (SPEC change approved 2026-12-19).** `tapCache` also
   holds each ⚓'s rect; `onMotionUp` falls back to it when no link is
   hit; `showAnchor` spotlights that ⚓'s own instance in place.
11. [x] **Second tablet check (2026-12-19).** Missed taps (first link
   tap, every ⚓ tap): the tap cache kept an empty page read taken while
   the host was still reloading. `ensurePageLoaded` now re-reads briefly
   and never keeps an empty read. ⚓ still cut off at the top: put it on
   the box's second line (experiment).
12. [x] **Marker ⊙ instead of ⚓ (Vincent, 2026-12-19).** ⚓ is not in the
   tablet's main font and was cut off at the top; ⊙ sits in the same
   Unicode block as TermDefinition's ≝. Box back to 50 px, the second-line
   experiment reverted. SPEC.md rename pending approval.
13. [x] **Rename to SpotLinks (Vincent, 2026-12-19).** Folder, plugin ID,
   names, log tag, tags SL_*; SPEC.md "anchor" → "spot", "⚓" → "⊙"
   (approved); on-screen words follow. Internal identifiers keep "anchor".
