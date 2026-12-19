// REQ-500, REQ-540/550: finding the anchor, telling the original from a
// pasted copy. Reference: the tablet's behaviour seen in the spike — a paste
// gives new numbers, the original keeps its own (PLAN.md step 2).
import {world} from '../fakes/snPluginLib';
import {freshWorld, makeAnchor, copyPaste, cutPaste, anchorStrokes, marks} from '../helpers/scenario';
import {findAnchor} from '../../src/logic/anchors';

jest.setTimeout(20000);
beforeEach(() => freshWorld());

test('found on its page', async () => {
  const id = await makeAnchor(1);
  const f = await findAnchor(world.currentFile, id, 1);
  expect(f.status).toBe('found');
  expect(f.status === 'found' && f.inst.page).toBe(1);
});

test('cut and pasted to another page: found there, ⚓ to heal (REQ-500)', async () => {
  const id = await makeAnchor(1);
  await cutPaste(1, 3, id);
  const f: any = await findAnchor(world.currentFile, id, 1);
  expect(f.status).toBe('found');
  expect(f.inst.page).toBe(3);
  expect(f.heal).toBe(true);
});

test('copy pasted on the same page: the original is the one with the recorded numbers (REQ-540)', async () => {
  const id = await makeAnchor(1);
  const original = anchorStrokes(1, id).map(e => e.numInPage).sort();
  await copyPaste(1, 1, id);
  expect(marks(1, id)).toHaveLength(2);
  const f: any = await findAnchor(world.currentFile, id, 1);
  expect(f.inst.strokes.map((e: any) => e.numInPage).sort()).toEqual(original);
});

test('copy pasted on another page: links keep going to the original (REQ-540)', async () => {
  const id = await makeAnchor(1);
  await copyPaste(1, 2, id);
  const f: any = await findAnchor(world.currentFile, id, 2);
  expect(f.inst.page).toBe(1);
});

test('erased: gone; a failed read: inconclusive, never gone (REQ-530)', async () => {
  const id = await makeAnchor(1);
  world.note().pages[1] = [];
  expect((await findAnchor(world.currentFile, id, 1)).status).toBe('gone');
  world.failNextReads = 2;
  expect((await findAnchor(world.currentFile, id, 1)).status).toBe('inconclusive');
});
