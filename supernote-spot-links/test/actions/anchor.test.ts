// REQ-200–220, REQ-300–310: create and redefine. Reference: the user's own
// stroke points (ink never moves) and numbers read back from the fake note.
import {world} from '../fakes/snPluginLib';
import {freshWorld, writeInk, makeAnchor, anchorStrokes, marks, els, kind} from '../helpers/scenario';
import {createAnchor, redefineAnchor} from '../../src/logic/anchorActions';
import {instancesOnPage, isOriginalHere} from '../../src/logic/anchors';
import {parseTag} from '../../src/utils/tags';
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
  const r = await redefineAnchor(world.currentFile, 1, [...old.strokes, old.mark, extra], old, true);
  expect(r.message).toBeNull();
  expect(r.id).toBe(id);
  expect(anchorStrokes(1, id)).toHaveLength(3);
  expect(marks(1, id)).toHaveLength(1);
  expect(isOriginalHere(await inst(1, id))).toBe(true);
});

test('redefine shrinks: left-out strokes stay as plain ink (REQ-300/310)', async () => {
  const id = await makeAnchor(1);
  const old = await inst(1, id);
  const keep = old.strokes[0], drop = old.strokes[1];
  const r = await redefineAnchor(world.currentFile, 1, [keep], old, true);
  expect(r.message).toBeNull();
  expect(anchorStrokes(1, id).map(pts)).toEqual([pts(keep)]);
  const plain = els(1).filter(e => e.type === 0 && kind(e) === 'unknown');
  expect(plain.map(pts)).toEqual([pts(drop)]);
});

test('a write that lands nothing keeps the user ink (B-102)', async () => {
  const a = writeInk(1, 3000, 3000);
  world.currentPage = 1;
  world.dropNextWrites = 1;
  expect((await createAnchor(world.currentFile, 1, [a])).message).toBe(MSG.inkKept);
  expect(els(1).filter(e => e.type === 0).map(pts)).toEqual([pts(a)]);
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
    const g = await redefineAnchor(world.currentFile, 1, lassoed([...old.strokes, old.mark, ...E]), old, true);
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
    const sNow = old.strokes.find(e => near(e, S));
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
