# Decisions

## 2026-12-19 — CR-001 nothing stored outside the note

**Decision**: an anchor is its tagged strokes (`AL_A:<id>`) and its ⚓
(`AL_M:<id>:<page>:<nums>`); a link is a native stroke link tagged
`AL_L:<id>`. No per-note record file, no previews.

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

## 2026-12-19 — Verification argument: the Anchor button

Every lasso action goes through the one Anchor button, and the choice
pop-up lists only `classify()`'s output — enforced by
`test/structure/anchor-button.test.ts`. So what each selection offers
(REQ-020–130) is covered by `test/unit/classify.test.ts`; the button
and the pop-up itself (render, pen taps) are manual once (TC-001, TC-003).
