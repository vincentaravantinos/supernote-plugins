# Decisions

## 2026-12-19 — CR-001 nothing stored outside the note

**Decision**: an anchor is its tagged strokes (`SL_A:<id>`) and its ⚓
(`SL_M:<id>:<page>:<nums>`); a link is a native stroke link tagged
`SL_L:<id>`. No per-note record file, no previews.

**Alternatives rejected**: TermDefinition's per-note record (symbol
table keyed by file path) — the source of its renamed/copied-note bugs;
an anchor lookup then costs a full scan only after a move, and the
tapped link is repointed so the next tap is direct.

**Verification argument**: REQ-700/710 hold by construction; structure
check `test/structure/no-note-state.test.ts` fails if `src/` starts
storing anything outside the note. Manual TC-015/016 still run (restart
and file-manager copy are host behaviour).

## 2026-12-19 — CR-001 links never rewrite the user's ink

**Decision**: "Link there" only adds a link element over the lassoed
strokes; their numbers are remembered between "Link to anchor" and
"Link there" (in memory). Only handwriting is linkable for now.

**Alternatives rejected**: tagging the source strokes (delete +
reinsert, TermDefinition's reference path — its riskiest writes, B-102);
text links (the SDK's text link creates new linked text, not a link on
an existing text box); picture links (no such link type).

## 2026-12-19 — CR-001 original vs pasted copy by recorded stroke numbers

**Decision**: the ⚓ records its anchor's page and stroke numbers. The
instance whose strokes are exactly those numbers on that page is the
original; failing that, the one whose numbers match (pages moved), or
the only one (cut and pasted). Other instances are copies; using one
(Redefine, Link there) gives it a new id. A moved anchor's ⚓ is
rewritten on the next tap.

**Alternatives rejected**: stroke uuids — the spike (2026-12-19) showed
every read hands out new ones; TermDefinition's refusal of duplicates
(REQ-540/550 ask for the copy to work). Cut, paste *and* copy before
the plugin sees either stays ambiguous: the first copy found wins.

**Constraint**: spike — `numInPage` survives restart, isn't renumbered
when other strokes are cut, and a paste gets new numbers.

## 2026-12-19 — Verification argument: the Spot button

Every lasso action goes through the one Spot button, and the choice
pop-up lists only `classify()`'s output — enforced by
`test/structure/anchor-button.test.ts`. So what each selection offers
(REQ-020–130) is covered by `test/unit/classify.test.ts`; the button
and the pop-up itself (render, pen taps) are manual once (TC-001, TC-003).

## 2026-12-19 — CR-001 marker ⊙, a text glyph from the tablet's main font

**Decision**: the marker is the text glyph ⊙ in a 50 px box, the same
setup as TermDefinition's ≝.

**Alternatives rejected**: ⚓ — not in the tablet's main font; the
fallback glyph overflows its line and the tablet cuts its top off,
whatever the box size (two on-device tries); ⚓ drawn as plugin strokes —
more code for a picture Vincent was ready to change; ※ and § (Vincent
picked ⊙: "target", and it sits in the same Unicode block as ≝).

## 2026-12-20 — B-007: match the lasso onto the page after the save

**Decision**: `writeAnchor` reads the lassoed points before closing the
lasso, re-reads the page after its save, and matches each lassoed stroke
there by tag + shape (points as fractions of the element's EMR space,
±0.5 %). The spot, its ⊙ and the delete list come from that read; the new
strokes' numbers from the read right after the insert. Nothing matched →
refuse, nothing written.

**Alternatives rejected**: deleting by lasso / pre-save numbers (B-007:
the save renumbered the lasso and inserts reused the freed numbers);
saving before reading the lasso (untested on-device whether a save with
the lasso open behaves better); matching by uuid (new on every read).

**Pruned (bug-investigation step 10)**: first attempt (10db072) read
points through the fake SDK's `_data`, absent on the tablet — every
Redefine refused. Replaced by the accessor read; structure check
`test/structure/sdk-accessors.test.ts` keeps `_data` out of `src/`.
Kept, with log evidence (run 2026-12-19 21:41:39–44): fake rules "save
renumbers a lassoed selection" and "inserts reuse freed numbers"; the
"new strokes all found or keep the originals" guard (⊙ was written with
no strokes).

## 2026-12-20 — CR-003 spots tag content in place

**Decision**: Create/Redefine set `SL_A:<id>` on the lassoed strokes, text
boxes and shapes with one batched `modifyElements` (links and our padding
dots untouched, strokes rescaled to page scale first), read back by shape
and retried; the ⊙ records the numbers read after tagging.

**Alternatives rejected**: rewriting strokes as tagged copies (CR-001) —
deletes links over them and can't carry text boxes or shapes; one write +
reload per element — jammed the host's queue (current page went to -1,
spike); excluding content another plugin tags (draft REQ-150/240) — a
plugin can't see another's `userData`, and TermDefinition kept working.

**Verification argument**: every content type goes through `tagContent`
(structure check `test/structure/tag-in-place.test.ts`); manual TC-019
(mixed content) and TC-020 (links) cover the host side.

## 2026-12-22 — B-015: never act during the tablet's lookup of a link to another path

**Decision**: a tapped link whose stored path isn't the open note's is left
to the tablet: no jump, search, repair or spotlight until it has jumped
(up to 15 s), else step aside. A tap still short of its spotlight after
30 s no longer blocks later taps (`tapGuard.ts`).

**Alternatives rejected**: rewriting every link's path when a renamed note
opens — writes on a mere open; jumping after a short wait (first fix,
5 s) — the copy's which-note question outlasts it and our later jump to
the found spot crashed the Note app the same way.

**Kept after pruning** (two fix attempts): host wait (TC-016 pass), step
aside (copy crash, log 2026-12-21 07:51:13), stale-tap clearing (dead taps
after the crash, log 07:39:45; not re-seen since the crash is gone).
Nothing dropped: the first attempt's wait was kept and lengthened.

## 2026-12-22 — B-016: wait 3 s, not 15 s, for the tablet's jump

**Decision**: `HOST_LOOKUP_MS` = 3 s (was 15 s, B-015). "Working…" covers the
tablet's which-note question during that wait; 3 s is acceptable for so rare
a case, and a lookup slower than that just gets no spotlight.

**Alternatives rejected**: hiding "Working…" until the tablet has jumped and
waiting 15 s — keeps the spotlight more often, but more code and a REQ-600
exception; detecting the question — the SDK reports neither the tablet's
pop-ups nor the file id behind the question.
