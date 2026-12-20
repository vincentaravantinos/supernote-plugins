// B-102: define, redefine and assign definition replace the user's ink with
// tagged copies. The original is deleted only once every copy is on the
// page; otherwise the user keeps their ink and gets a failure message.
// Reference: the stroke's own points, exactly as the test wrote them.
import {freshWorld, defineTerm, insertReference, writeInk, termElements, referenceStrokes} from '../helpers/scenario';
import {defineAction} from '../../src/logic/defineAction';
import {renameAction} from '../../src/logic/renameAction';
import {assignDefinitionAction} from '../../src/logic/assignDefinitionAction';
import {getOrCreateTable} from '../../src/logic/symbolTable';
import {world, PluginFileAPI} from '../fakes/snPluginLib';

jest.setTimeout(20000);

const pointsOf = (e: any) => JSON.stringify(e.stroke?.points?._data ?? []);
// The written ink's shape is still somewhere on the page (original or copy).
const inkOnPage = (page: number, ink: any) =>
  world.note().pages[page].some((e: any) => e.type === 0 && pointsOf(e) === pointsOf(ink));
const snapshot = (page: number) =>
  JSON.stringify(world.note().pages[page].map((e: any) => [e.numInPage, e.userData ?? '']));

beforeEach(() => freshWorld());

describe('insert reports success but lands nothing', () => {
  test('define keeps the ink and leaves no half-made term', async () => {
    const ink = writeInk(1, 3000, 3000);
    world.currentPage = 1;
    world.dropNextWrites = 1;
    const msg = await defineAction(world.currentFile, 1, [ink]);
    expect(msg).toBeTruthy();
    expect(inkOnPage(1, ink)).toBe(true);
    expect((await getOrCreateTable(world.currentFile)).symbols).toHaveLength(0);
  });

  test('redefine keeps the new ink and the old term', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const oldTerm = termElements(1, id).length;
    const ink = writeInk(1, 6000, 3000);
    world.currentPage = 1;
    world.dropNextWrites = 1;
    const msg = await renameAction(world.currentFile, 1, id, [ink]);
    expect(msg).toBeTruthy();
    expect(inkOnPage(1, ink)).toBe(true);
    expect(termElements(1, id)).toHaveLength(oldTerm);
  });

  test('assign definition keeps the ink', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const ink = writeInk(1, 6000, 3000);
    world.currentPage = 1;
    world.dropNextWrites = 1;
    const msg = await assignDefinitionAction(world.currentFile, 1, id, [ink]);
    expect(msg).toBeTruthy();
    expect(inkOnPage(1, ink)).toBe(true);
  });

  test('redefine: a reference whose copy did not land keeps its old ink', async () => {
    const id = await defineTerm(1, 3000, 3000);
    await insertReference(2, id);
    const oldRef = referenceStrokes(2, id).map(pointsOf);
    expect(oldRef.length).toBeGreaterThan(0);
    const real = PluginFileAPI.insertElements;
    let dropped = false;
    const spy = jest.spyOn(PluginFileAPI, 'insertElements').mockImplementation(async (p: string, page: number, els: any[]) => {
      if (page === 2 && !dropped) { dropped = true; return {success: true, result: undefined}; }
      return real(p, page, els);
    });
    try {
      world.currentPage = 1;
      await renameAction(world.currentFile, 1, id, [writeInk(1, 6000, 3000)]);
    } finally { spy.mockRestore(); }
    expect(dropped).toBe(true);
    expect(referenceStrokes(2, id).map(pointsOf)).toEqual(expect.arrayContaining(oldRef));
  });
});

describe('one copy fails to build → refused, note unchanged', () => {
  test('define', async () => {
    const a = writeInk(1, 3000, 3000), b = writeInk(1, 3000, 4500);
    world.currentPage = 1;
    const before = snapshot(1);
    world.failNextCreates = 1;
    expect(await defineAction(world.currentFile, 1, [a, b])).toBeTruthy();
    expect(snapshot(1)).toBe(before);
  });

  test('redefine', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const a = writeInk(1, 6000, 3000), b = writeInk(1, 6000, 4500);
    world.currentPage = 1;
    const before = snapshot(1);
    world.failNextCreates = 1;
    expect(await renameAction(world.currentFile, 1, id, [a, b])).toBeTruthy();
    expect(snapshot(1)).toBe(before);
  });

  test('assign definition', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const a = writeInk(1, 6000, 3000), b = writeInk(1, 6000, 4500);
    world.currentPage = 1;
    const before = snapshot(1);
    world.failNextCreates = 1;
    expect(await assignDefinitionAction(world.currentFile, 1, id, [a, b])).toBeTruthy();
    expect(snapshot(1)).toBe(before);
  });
});

describe('one stroke cannot be read → refused, note unchanged', () => {
  const unreadable = (s: any) => { const c = {...s}; delete c.stroke; return c; };

  test('define', async () => {
    const a = writeInk(1, 3000, 3000), b = writeInk(1, 3000, 4500);
    world.currentPage = 1;
    const before = snapshot(1);
    expect(await defineAction(world.currentFile, 1, [a, unreadable(b)])).toBeTruthy();
    expect(snapshot(1)).toBe(before);
  });

  test('assign definition', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const a = writeInk(1, 6000, 3000), b = writeInk(1, 6000, 4500);
    world.currentPage = 1;
    const before = snapshot(1);
    expect(await assignDefinitionAction(world.currentFile, 1, id, [a, unreadable(b)])).toBeTruthy();
    expect(snapshot(1)).toBe(before);
  });
});

// B-105: the save before the write can commit the lasso as moved — the
// lassoed ink gets new numbers and the copies reuse the old ones. The
// originals must still be the ones deleted: the term ends up complete,
// with no plain leftover of the lassoed ink.
describe('save renumbers the lassoed ink', () => {
  const {parseTag} = require('../../src/utils/tags');
  const plain = (page: number) => world.note().pages[page].filter((e: any) => e.type === 0 && !e.userData);
  const tagged = (page: number, id: string, kinds: string[]) =>
    world.note().pages[page].filter((e: any) => { const t = parseTag(e.userData); return kinds.includes(t.kind) && t.id === id; });
  const lasso = (els: any[]) => { world.lasso = els; world.shiftLassoOnNextSave = 1; return els; };

  test('define', async () => {
    const ink = writeInk(1, 3000, 3000);
    world.currentPage = 1;
    expect(await defineAction(world.currentFile, 1, lasso([ink]))).toBeNull();
    const id = (await getOrCreateTable(world.currentFile)).symbols[0].id;
    expect(tagged(1, id, ['def', 'defm'])).toHaveLength(1);
    expect(plain(1)).toHaveLength(0);
  });

  test('redefine with new ink', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const ink = writeInk(1, 6000, 3000);
    world.currentPage = 1;
    expect(await renameAction(world.currentFile, 1, id, lasso([ink]))).toBeNull();
    expect(tagged(1, id, ['def', 'defm']).map(pointsOf)).toHaveLength(1);
    expect(plain(1)).toHaveLength(0);
  });

  test('redefine keeping the old ink in the lasso', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const old = tagged(1, id, ['def', 'defm']);
    const ink = writeInk(1, 6000, 3000);
    world.currentPage = 1;
    expect(await renameAction(world.currentFile, 1, id, lasso([...old, ink]))).toBeNull();
    expect(tagged(1, id, ['def', 'defm'])).toHaveLength(2);
    expect(tagged(1, id, ['defmark'])).toHaveLength(1);
    expect(plain(1)).toHaveLength(0);
  });

  test('assign definition, keeping earlier definition ink', async () => {
    const id = await defineTerm(1, 3000, 3000);
    world.currentPage = 1;
    expect(await assignDefinitionAction(world.currentFile, 1, id, [writeInk(1, 6000, 3000)])).toBeNull();
    const kept = tagged(1, id, ['defcontent']);
    const ink = writeInk(1, 6000, 5000);
    expect(await assignDefinitionAction(world.currentFile, 1, id, lasso([...kept, ink]))).toBeNull();
    expect(tagged(1, id, ['defcontent'])).toHaveLength(2);
    expect(plain(1)).toHaveLength(0);
  });

  // The lasso was dragged before pressing the button: the term is made
  // where the ink is now. Reference: the page's own ink after the move.
  const dragged = () => { world.lassoShiftEMR = {x: 600, y: -900}; };
  const movedPoints = (ink: any) => JSON.stringify(ink.stroke.points._data.map((q: any) => ({x: q.x + 600, y: q.y - 900})));

  test('define after a drag: the term is where the ink is now', async () => {
    const ink = writeInk(1, 3000, 3000);
    world.currentPage = 1;
    dragged();
    expect(await defineAction(world.currentFile, 1, lasso([ink]))).toBeNull();
    const id = (await getOrCreateTable(world.currentFile)).symbols[0].id;
    expect(tagged(1, id, ['def', 'defm']).map(pointsOf)).toEqual([movedPoints(ink)]);
    expect(plain(1)).toHaveLength(0);
  });

  test('redefine after a drag', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const ink = writeInk(1, 6000, 3000);
    world.currentPage = 1;
    dragged();
    expect(await renameAction(world.currentFile, 1, id, lasso([ink]))).toBeNull();
    expect(tagged(1, id, ['def', 'defm']).map(pointsOf)).toEqual([movedPoints(ink)]);
    expect(plain(1)).toHaveLength(0);
  });

  test('assign definition after a drag', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const ink = writeInk(1, 6000, 3000);
    world.currentPage = 1;
    dragged();
    expect(await assignDefinitionAction(world.currentFile, 1, id, lasso([ink]))).toBeNull();
    expect(tagged(1, id, ['defcontent']).map(pointsOf)).toEqual([movedPoints(ink)]);
    expect(plain(1)).toHaveLength(0);
  });

  test('an identical copy elsewhere is left alone when the ink did not move', async () => {
    const ink = writeInk(1, 3000, 3000);
    const copy = writeInk(1, 3600, 2100);
    world.currentPage = 1;
    expect(await defineAction(world.currentFile, 1, [ink])).toBeNull();
    expect(plain(1).map(pointsOf)).toEqual([pointsOf(copy)]);
  });

  test('lassoed ink no longer on the page after the save → refused, note unchanged', async () => {
    const ink = writeInk(1, 3000, 3000);
    world.note().pages[1] = world.note().pages[1].filter((e: any) => e.numInPage !== ink.numInPage);
    world.currentPage = 1;
    const before = snapshot(1);
    expect(await defineAction(world.currentFile, 1, [ink])).toBeTruthy();
    expect(snapshot(1)).toBe(before);
    expect((await getOrCreateTable(world.currentFile)).symbols).toHaveLength(0);
  });
});
