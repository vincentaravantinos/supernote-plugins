# PLAN — CR-062/063: go straight to a moved term, repair all its references

1. [x] Tests first (failing): `test/actions/moved-term-tap.test.ts`
   - tap a reference to a moved term → ends on the new page with the
     spotlight, no message; the term's other references (other pages)
     link to the new page too (REQ-030/032/131/135).
   - same, but the jump never lands → REQ-035 message.
2. [x] `src/logic/symbolTable.ts`: extract healTable's CR-015 loop into
   `repairRefLinks(filePath, symbolId, refs, defPage, getPageEls)`
   (returns repaired pages); healTable uses it. `resolveMovedDefinition`
   repairs every ref of the scanned symbol through it (not just the
   tapped one) and returns `repairedPages`.
3. [x] `src/index.ts` onMotionUp: navigate+spotlight becomes a local
   `goAndSpotlight(defPage)`; on 'moved': invalidate every repaired page,
   then `goAndSpotlight(newDefPage)` once — 'shown' done, 'not-landed' →
   REQ-035 message, anything else → close quietly (no second repair).
   Drop the "tap again" messages.
