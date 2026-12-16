// B-098 / REQ-014: a term whose ink ends too close to the right page edge
// for its ≝ is refused on define and redefine, and the note is unchanged.
// Reference: ink positions chosen by the test (screen x of the ink's right
// end = 1403 − y·1403/11864), the ≝ needing ~81 px right of the ink.
import {freshWorld, defineTerm, writeInk, termElements} from '../helpers/scenario';
import {defineAction} from '../../src/logic/defineAction';
import {renameAction} from '../../src/logic/renameAction';
import {getOrCreateTable} from '../../src/logic/symbolTable';
import {parseTag} from '../../src/utils/tags';
import {RIGHT_EDGE_REFUSAL} from '../../src/logic/refusals';
import {world} from '../fakes/snPluginLib';

jest.setTimeout(20000);

const snapshot = (page: number) =>
  JSON.stringify(world.note().pages[page].map((e: any) => [e.numInPage, e.userData ?? '']));
const kind = (e: any) => parseTag(e.userData).kind;

// EMR y of the ink's right end → its screen x (see header).
const NEAR_EDGE = [100, 600];   // ≈1391 px, ≈1332 px: no room for the ≝
const CLEAR = 750;              // ≈1314 px: room for the ≝

describe.each(NEAR_EDGE)('ink at EMR y=%i (too close to the right edge)', y => {
  beforeEach(() => freshWorld());

  test('define is refused, note unchanged', async () => {
    const ink = writeInk(1, 3000, y);
    world.currentPage = 1;
    const before = snapshot(1);
    const msg = await defineAction(world.currentFile, 1, [ink]);
    expect(msg).toBe(RIGHT_EDGE_REFUSAL);
    expect(snapshot(1)).toBe(before);
    expect((await getOrCreateTable(world.currentFile)).symbols).toHaveLength(0);
  });

  test('redefine is refused, note unchanged', async () => {
    const id = await defineTerm(1, 3000, 3000);
    const ink = writeInk(1, 6000, y);
    world.currentPage = 1;
    const before = snapshot(1);
    const msg = await renameAction(world.currentFile, 1, id, [ink]);
    expect(msg).toBe(RIGHT_EDGE_REFUSAL);
    expect(snapshot(1)).toBe(before);
  });
});

test('ink with room for the ≝ → defined, preview of its own strokes only', async () => {
  freshWorld();
  const id = await defineTerm(1, 3000, CLEAR);
  world.currentPage = 1;
  const ink = writeInk(1, 6000, CLEAR);
  expect(await renameAction(world.currentFile, 1, id, [ink])).toBeNull();
  const own = termElements(1, id).filter(e => ['def', 'defm'].includes(kind(e))).map(e => e.numInPage);
  const sym = (await getOrCreateTable(world.currentFile)).symbols.find(s => s.id === id);
  expect(sym?.previewPath).toBeTruthy();
  expect([...(world.previewSelections.get(sym!.previewPath!) ?? [])].sort()).toEqual([...own].sort());
});
