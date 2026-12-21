# PLAN — B-012 (DIAGNOSTIC.md approved 2026-12-21)
1. [x] test/fakes/snPluginLib.ts: `lostNextReads` fault (success + [] on any read: another plugin's read took the shared temp file). test/unit/resolve.test.ts: an empty first read is re-read before the host's link jump lands (fails first).
2. [x] src/logic/resolve.ts: `getElementsUntil` gets `firstDelayMs` (default `delayMs`); `waitOnPage` checks the page at least once. src/logic/tapCache.ts: `ensurePageLoaded` passes `firstDelayMs = 0`.
