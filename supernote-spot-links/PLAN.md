# PLAN: B-002 timer-free re-read wait

1. [x] test/unit/resolve.test.ts: with timers frozen (fake timers, never
   advanced), `ensurePageLoaded` after two empty reads still loads the
   link; and `getElementsUntil` stops retrying when the shown page changes.
   Fails first.
2. [x] src/logic/resolve.ts: replace the `setTimeout` wait with an await
   loop of `getCurrentPageNum` until `delayMs` has passed; stop retrying
   if the shown page changes during the wait. No other file changes
   (all callers share this helper).
