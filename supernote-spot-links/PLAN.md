# PLAN — B-015 renamed-note link tap

1. [x] test/actions/link.test.ts: failing tests — (a) link whose stored path
   ≠ open note, host jumps late (~300 ms): no `jumpToPage`, spotlight shown;
   (b) same path, host never jumps: `jumpToPage` still called (B-060);
   (c) a tap flow stuck >10 s before its spotlight is cleared by the next
   tap, which then works.
2. [x] src/logic/tapCache.ts: `LinkHit.destPath` from `el.link.destPath`.
3. [x] src/logic/highlightManager.ts: `pollForPage` gets an optional time
   budget; `navigateTo(defPage, hostRepairs)` — when true, poll up to
   HOST_LOOKUP_MS (5 s) and never jump ourselves.
4. [x] src/index.ts: `followLink` passes `hit.destPath !== filePath`;
   `_tapInFlight` → start time + "spotlight reached" flag + generation;
   `onMotionUp` clears a flow stuck >TAP_STALE_MS (10 s) before its
   spotlight (and releases busy); a stale flow never spotlights.
5. [x] src/constants.ts: HOST_LOOKUP_MS, TAP_STALE_MS.
