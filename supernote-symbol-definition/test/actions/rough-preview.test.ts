// CR-068 / REQ-020, REQ-164: a rough preview beats none. When the plugin's
// own lasso around a term's strokes picks up extra elements or misses a
// stroke, the preview is still saved; only a selection holding none of the
// term's strokes (or nothing at all) gives no preview.
// Reference: the term's own tagged strokes as stored, and the elements the
// test itself placed — not the capture's own selection rule.
import {freshWorld, defineTerm, writeInk, termElements} from '../helpers/scenario';
import {handleRepairButton} from '../../src/index';
import {getPickerState, dismissMessage} from '../../src/logic/pickerBridge';
import {getOrCreateTable} from '../../src/logic/symbolTable';
import {captureLassoPreview} from '../../src/utils/elementSerializer';
import {parseTag} from '../../src/utils/tags';
import {world} from '../fakes/snPluginLib';

jest.setTimeout(20000);

const PAGE = {width: 1404, height: 1872};
const kind = (e: any) => parseTag(e.userData).kind;
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
const ownInk = (page: number, id: string) =>
  termElements(page, id).filter(e => ['def', 'defm'].includes(kind(e))).map(e => e.numInPage);

async function previewOf(id: string) {
  return (await getOrCreateTable(world.currentFile)).symbols.find(s => s.id === id)?.previewPath;
}

// A stroke the term claims but that the page doesn't hold — the host
// leaves it out of any lasso, as it does a stroke whose own box sticks out.
function phantomStroke(page: number, x: number, y: number): any {
  const s = writeInk(page, x, y);
  world.note().pages[page] = world.note().pages[page].filter((e: any) => e.numInPage !== s.numInPage);
  return s;
}

test('Repair terms: the ≝ caught by the lasso → preview still saved, with the term\'s ink', async () => {
  freshWorld();
  const id = await defineTerm(2);
  const old = (await previewOf(id))!;
  world.files.delete(old);
  world.previewSelections.clear();
  // The ≝ sits right against the ink (e.g. clamped at the page's right edge).
  const marker = termElements(2, id).find(e => kind(e) === 'defmark');
  marker.textBox.textRect = {left: 0, top: 0, right: PAGE.width, bottom: PAGE.height};
  world.currentPage = 0;
  const done = handleRepairButton();
  const end = Date.now() + 8000;
  while (getPickerState().mode !== 'message' && Date.now() < end) await new Promise(r => setTimeout(r, 5));
  dismissMessage();
  await done;
  const drawn = world.previewSelections.get(old)!;
  expect(drawn).toBeDefined();
  expect(drawn).toEqual(expect.arrayContaining(ownInk(2, id)));
  expect(drawn).toContain(marker.numInPage);
});

test('a term stroke the lasso misses → preview of the strokes it caught', async () => {
  freshWorld();
  world.currentPage = 1;
  const real = writeInk(1, 3000, 3000);
  const missed = phantomStroke(1, 3000, 4000);
  const path = await captureLassoPreview([real, missed], PAGE, 'sym_t', 'test', true);
  expect(path).toBeTruthy();
  expect(world.previewSelections.get(path!)).toEqual([real.numInPage]);
});

test('lasso catches none of the term\'s strokes (only other ink) → no preview', async () => {
  freshWorld();
  world.currentPage = 1;
  const other = writeInk(1, 3000, 3000);
  // The term's only stroke lies over the other ink but isn't selectable.
  const missed = phantomStroke(1, 3000, 3000);
  world.lasso = [];
  expect(await captureLassoPreview([missed], PAGE, 'sym_t', 'test', true)).toBeUndefined();
  expect(world.previewSelections.size).toBe(0);
  expect(other).toBeTruthy();
});

test('lasso selects nothing → no preview, the lasso already active isn\'t captured', async () => {
  freshWorld();
  world.currentPage = 1;
  const userLasso = writeInk(1, 9000, 9000);
  world.lasso = [userLasso];
  const missed = phantomStroke(1, 3000, 3000);
  expect(await captureLassoPreview([missed], PAGE, 'sym_t', 'test', true)).toBeUndefined();
  expect(world.previewSelections.size).toBe(0);
});
