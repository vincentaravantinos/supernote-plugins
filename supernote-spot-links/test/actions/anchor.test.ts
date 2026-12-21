// REQ-200–230, REQ-300–310: create and redefine. Reference: the user's own
// stroke points (ink never moves) and numbers read back from the fake note.
import {world} from '../fakes/snPluginLib';
import {freshWorld, writeInk, makeAnchor, copyPaste, anchorStrokes, marks, els, kind, idOf, links} from '../helpers/scenario';
import {PAGE_EMR} from '../fakes/snPluginLib';
import {PluginFileAPI} from 'sn-plugin-lib';
import {createAnchor, redefineAnchor, healMark} from '../../src/logic/anchorActions';
import {instancesOnPage, isOriginalHere} from '../../src/logic/anchors';
import {parseTag} from '../../src/utils/tags';
import {contentScreenRect, getPageSizeOrDefault} from '../../src/utils/elementSerializer';
import {MSG} from '../../src/logic/refusals';

jest.setTimeout(20000);
const pts = (e: any) => JSON.stringify(e.stroke.points._data);
const inst = async (page: number, id: string) => (await instancesOnPage(world.currentFile, page, els(page), id))[0];

beforeEach(() => freshWorld());

test('create: strokes tagged in place, ⊙ records their numbers (REQ-200/210)', async () => {
  const a = writeInk(1, 3000, 3000), b = writeInk(1, 3000, 4500);
  const before = [pts(a), pts(b)].sort();
  world.currentPage = 1;
  const r = await createAnchor(world.currentFile, 1, [a, b]);
  expect(r.message).toBeNull();
  const s = anchorStrokes(1, r.id);
  expect(s.map(pts).sort()).toEqual(before);
  expect(els(1).filter(e => e.type === 0 && !e.userData)).toHaveLength(0);
  const m = marks(1, r.id);
  expect(m).toHaveLength(1);
  const t: any = parseTag(m[0].userData);
  expect(t.page).toBe(1);
  expect([...t.nums].sort()).toEqual(s.map(e => e.numInPage).sort());
  expect(isOriginalHere(await inst(1, r.id))).toBe(true);
});

test('⊙ sits right of the ink, vertically centred (REQ-210)', async () => {
  const id = await makeAnchor(1);
  const r = marks(1, id)[0].textBox.textRect;
  // screen x = 1403 − emrY·1403/11864: ink spans EMR y 3000..6100 → x ≈ 682..1048
  expect(r.left).toBeGreaterThan(1048);
});

test('no room for the ⊙ → refused, note unchanged (REQ-220)', async () => {
  const ink = writeInk(1, 3000, 100);
  const snap = JSON.stringify(els(1).map(e => [e.numInPage, e.userData]));
  world.currentPage = 1;
  expect((await createAnchor(world.currentFile, 1, [ink])).message).toBe(MSG.rightEdge);
  expect(JSON.stringify(els(1).map(e => [e.numInPage, e.userData]))).toBe(snap);
});

test('redefine grows the anchor; ⊙ follows; id kept (REQ-300, REQ-210)', async () => {
  const id = await makeAnchor(1);
  const extra = writeInk(1, 3000, 6500);
  const old = await inst(1, id);
  const r = await redefineAnchor(world.currentFile, 1, [...old.content, old.mark, extra], old, true);
  expect(r.message).toBeNull();
  expect(r.id).toBe(id);
  expect(anchorStrokes(1, id)).toHaveLength(3);
  expect(marks(1, id)).toHaveLength(1);
  expect(isOriginalHere(await inst(1, id))).toBe(true);
});

test('redefine: a delete of the old ⊙ that reports success but lands nothing is retried (REQ-300, B-013)', async () => {
  const id = await makeAnchor(1);
  const extra = writeInk(1, 3000, 6500);
  const old = await inst(1, id);
  world.dropNextDeletes = 1;
  const r = await redefineAnchor(world.currentFile, 1, [...old.content, old.mark, extra], old, true);
  expect(r.message).toBeNull();
  expect(marks(1, id)).toHaveLength(1);
});

test('redefine of a pasted copy: its old ⊙ goes even if the first delete lands nothing (REQ-550, B-013)', async () => {
  const id = await makeAnchor(1);
  const old = await inst(1, id);
  world.dropNextDeletes = 1;
  const r = await redefineAnchor(world.currentFile, 1, [...old.content, old.mark], old, false);
  expect(r.message).toBeNull();
  expect(marks(1, id)).toHaveLength(0);
  expect(marks(1, r.id)).toHaveLength(1);
});

// A copy pasted on the same page, moved below the original (the tablet pastes
// where the user drops it; the fake pastes in place).
async function samePageCopy(id: string) {
  const orig = [...anchorStrokes(1, id), ...marks(1, id)];
  await copyPaste(1, 1, id);
  const pasted = els(1).filter(e => (anchorStrokes(1, id).includes(e) || marks(1, id).includes(e)) && !orig.includes(e));
  for (const e of pasted) {
    if (e.type === 0) for (const q of e.stroke.points._data) q.x += 4000;
  }
  const strokes = pasted.filter(e => e.type === 0);
  const box = (await contentScreenRect(strokes, await getPageSizeOrDefault(world.currentFile, 1)))!;
  const r = pasted.find(e => e.type === 500).textBox.textRect;
  const h = r.bottom - r.top, cy = (box.top + box.bottom) / 2;
  Object.assign(r, {top: cy - h / 2, bottom: cy + h / 2});
  return (await instancesOnPage(world.currentFile, 1, els(1), id)).find(i => !isOriginalHere(i))!;
}

test('redefine of a copy on the same page: the original keeps its ⊙ (REQ-550, B-014)', async () => {
  const id = await makeAnchor(1);
  const copy = await samePageCopy(id);
  const r = await redefineAnchor(world.currentFile, 1, [...copy.content, copy.mark], copy, false);
  expect(r.message).toBeNull();
  expect(marks(1, id)).toHaveLength(1);
  expect(marks(1, r.id)).toHaveLength(1);
});

test('redefine of a copy on the same page, first delete lands nothing: only the copy\'s old ⊙ goes (REQ-550, B-014)', async () => {
  const id = await makeAnchor(1);
  const copy = await samePageCopy(id);
  const origMark = marks(1, id).find(m => m !== copy.mark);
  world.dropNextDeletes = 1;
  const r = await redefineAnchor(world.currentFile, 1, [...copy.content, copy.mark], copy, false);
  expect(r.message).toBeNull();
  expect(marks(1, id)).toEqual([origMark]);
  expect(marks(1, r.id)).toHaveLength(1);
});

test('heal of a copy on the same page: the original keeps its ⊙ (B-014)', async () => {
  const id = await makeAnchor(1);
  const copy = await samePageCopy(id);
  await healMark(world.currentFile, copy);
  expect(marks(1, id)).toHaveLength(2);
});

test('redefine shrinks: left-out strokes stay as plain ink (REQ-300/310)', async () => {
  const id = await makeAnchor(1);
  const old = await inst(1, id);
  const keep = old.content[0], drop = old.content[1];
  const r = await redefineAnchor(world.currentFile, 1, [keep], old, true);
  expect(r.message).toBeNull();
  expect(anchorStrokes(1, id).map(pts)).toEqual([pts(keep)]);
  const plain = els(1).filter(e => e.type === 0 && kind(e) === 'unknown');
  expect(plain.map(pts)).toEqual([pts(drop)]);
});

test('a write that lands nothing leaves the note as it was', async () => {
  const a = writeInk(1, 3000, 3000);
  world.currentPage = 1;
  world.dropNextWrites = 1;
  world.dropNextWrites = 3; // every retry lands nothing too
  expect((await createAnchor(world.currentFile, 1, [a])).message).toBe(MSG.inkKept);
  expect(els(1).filter(e => e.type === 0).map(pts)).toEqual([pts(a)]);
  expect(els(1).filter(e => e.userData)).toHaveLength(0);
});

// B-007: the save writeAnchor makes can commit the lasso as moved (new
// numbers, 1 px off); inserts then reuse the freed numbers. Reference: the
// user's ink as written, and the TC-006 replay from the run log.
describe('lasso moved by the save (B-007)', () => {
  const near = (a: any, b: any) => {
    const pa = a.stroke.points._data, pb = b.stroke.points._data;
    return pa.length === pb.length && pa.every((q: any, i: number) => Math.abs(q.x - pb[i].x) <= 16 && Math.abs(q.y - pb[i].y) <= 16);
  };
  const lassoed = (sel: any[]) => { world.lasso = sel.map(e => ({...e})); world.lassoMovesOnSave = true; return world.lasso; };

  async function spotSE(): Promise<{id: string; S: any; E: any[]}> {
    const S = writeInk(1, 3000, 3000);
    world.currentPage = 1;
    const r = await createAnchor(world.currentFile, 1, [S]);
    if (r.message) throw new Error(r.message);
    const E = [writeInk(1, 3000, 6000), writeInk(1, 3600, 6000), writeInk(1, 4200, 6000)];
    const old = await inst(1, r.id);
    const g = await redefineAnchor(world.currentFile, 1, lassoed([...old.content, old.mark, ...E]), old, true);
    if (g.message) throw new Error(g.message);
    return {id: r.id, S, E};
  }

  test('grow: S and E become the spot, one ⊙ recording them', async () => {
    const {id, S, E} = await spotSE();
    const s = anchorStrokes(1, id);
    expect(s).toHaveLength(4);
    expect([S, ...E].every(o => s.some(e => near(e, o)))).toBe(true);
    expect(els(1).filter(e => e.type === 0 && kind(e) === 'unknown')).toHaveLength(0);
    expect(marks(1, id)).toHaveLength(1);
    expect(isOriginalHere(await inst(1, id))).toBe(true);
  });

  test('shrink (TC-006 step 5): S alone is the spot, E stays plain, nothing lost', async () => {
    const {id, S, E} = await spotSE();
    const old = await inst(1, id);
    const sNow = old.content.find(e => near(e, S));
    const r = await redefineAnchor(world.currentFile, 1, lassoed([sNow, old.mark]), old, true);
    expect(r.message).toBeNull();
    const s = anchorStrokes(1, id);
    expect(s).toHaveLength(1);
    expect(near(s[0], S)).toBe(true);
    const plain = els(1).filter(e => e.type === 0 && kind(e) === 'unknown');
    expect(plain).toHaveLength(3);
    expect(E.every(o => plain.some(e => near(e, o)))).toBe(true);
    expect(marks(1, id)).toHaveLength(1);
    expect(isOriginalHere(await inst(1, id))).toBe(true);
  });

  test('lassoed ink gone from the page after the save → refused, nothing deleted', async () => {
    const a = writeInk(1, 3000, 3000);
    world.currentPage = 1;
    const gone = writeInk(1, 6000, 3000);
    world.note().pages[1] = els(1).filter(e => e.numInPage !== gone.numInPage); // erased since the lasso read
    const sel = [gone];
    const snap = JSON.stringify(els(1).map(e => [e.numInPage, e.userData]));
    expect((await createAnchor(world.currentFile, 1, sel)).message).toBe(MSG.inkKept);
    expect(JSON.stringify(els(1).map(e => [e.numInPage, e.userData]))).toBe(snap);
  });
});

// CR-003: any content. Reference: the content as the user made it (points,
// rects), and the link's destination as it was before.
describe('spots on any content', () => {
  const box = {left: 300, top: 400, right: 460, bottom: 450};
  const tagged = (page: number, id: string) => els(page).filter(e => kind(e) === 'anchor' && idOf(e) === id);

  test('handwriting, a text box and a shape become one spot; nothing moves (REQ-200)', async () => {
    const a = writeInk(1, 3000, 3000);
    const t = world.addText(1, box);
    const g = world.addGeo(1, [{x: 300, y: 500}, {x: 450, y: 520}]);
    const before = {ink: pts(a), rect: JSON.stringify(t.textBox.textRect), geo: JSON.stringify(g.geometry.points)};
    world.currentPage = 1;
    const r = await createAnchor(world.currentFile, 1, [a, t, g]);
    expect(r.message).toBeNull();
    const s = tagged(1, r.id);
    expect(s.map(e => e.type).sort()).toEqual([0, 500, 700]);
    expect(pts(s.find(e => e.type === 0))).toBe(before.ink);
    expect(JSON.stringify(s.find(e => e.type === 500).textBox.textRect)).toBe(before.rect);
    expect(JSON.stringify(s.find(e => e.type === 700).geometry.points)).toBe(before.geo);
    expect(isOriginalHere(await inst(1, r.id))).toBe(true);
  });

  test('a text box alone becomes a spot; its ⊙ sits right of it (REQ-200/210)', async () => {
    const t = world.addText(1, box);
    world.currentPage = 1;
    const r = await createAnchor(world.currentFile, 1, [t]);
    expect(r.message).toBeNull();
    const m = marks(1, r.id)[0].textBox.textRect;
    expect(m.left).toBeGreaterThanOrEqual(box.right);
    expect((m.top + m.bottom) / 2).toBeCloseTo((box.top + box.bottom) / 2, -1);
  });

  test('ink written at another scale stays where it is (REQ-200)', async () => {
    const foreign = {maxX: 20967, maxY: 15725};
    const a = world.addStroke(1, [{x: 4000, y: 4000}, {x: 4300, y: 4800}], '', foreign);
    world.currentPage = 1;
    const r = await createAnchor(world.currentFile, 1, [a]);
    expect(r.message).toBeNull();
    const s = tagged(1, r.id)[0];
    const q = s.stroke.points._data[0];
    // Same place on the page: same fraction of its own EMR space.
    expect(q.x / s.maxX).toBeCloseTo(4000 / foreign.maxX, 3);
    expect(q.y / s.maxY).toBeCloseTo(4000 / foreign.maxY, 3);
    expect(s.maxX).toBe(PAGE_EMR.maxX);
  });

  test('linked handwriting made a spot keeps its link and destination (REQ-230)', async () => {
    const a = writeInk(1, 3000, 3000), b = writeInk(1, 3000, 4500);
    await PluginFileAPI.insertElements(world.currentFile, 1, [{type: 600, userData: 'SL_L:other', link: {controlTrailNums: [a.numInPage, b.numInPage], destPage: 3, category: 1}}]);
    const lk = links(1)[0];
    world.currentPage = 1;
    const r = await createAnchor(world.currentFile, 1, [a, b, lk]);
    expect(r.message).toBeNull();
    const after = links(1);
    expect(after).toHaveLength(1);
    expect(after[0].userData).toBe('SL_L:other');
    expect(after[0].link.destPage).toBe(3);
    expect([...after[0].link.controlTrailNums].sort()).toEqual(tagged(1, r.id).map(e => e.numInPage).sort());
  });

  test('redefine shrink: the left-out text box is no longer part of the spot (REQ-310)', async () => {
    const a = writeInk(1, 3000, 3000);
    const t = world.addText(1, box);
    world.currentPage = 1;
    const r = await createAnchor(world.currentFile, 1, [a, t]);
    expect(r.message).toBeNull();
    const old = await inst(1, r.id);
    const ink = old.content.find((e: any) => e.type === 0);
    const g = await redefineAnchor(world.currentFile, 1, [ink, old.mark], old, true);
    expect(g.message).toBeNull();
    expect(tagged(1, r.id).map(e => e.type)).toEqual([0]);
    const tb = els(1).find(e => e.type === 500 && kind(e) !== 'mark');
    expect(tb.userData ?? '').toBe('');
    expect(JSON.stringify(tb.textBox.textRect)).toBe(JSON.stringify(box));
  });
});
