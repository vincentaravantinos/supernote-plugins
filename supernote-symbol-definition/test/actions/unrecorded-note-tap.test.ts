// B-101: a renamed or copied note has no term record yet. A tap before
// any plugin button must not call its terms gone; once the record is
// recovered (Terms), taps work as usual.
import {freshWorld, defineTerm, insertReference} from '../helpers/scenario';
import {onMotionDown, onMotionUp} from '../../src/index';
import {ensurePageLoaded, hitTest, invalidateAllLoadedPages} from '../../src/logic/refRectCache';
import {ensureHealthy} from '../../src/logic/symbolTable';
import {getPickerState, dismissHighlight} from '../../src/logic/pickerBridge';
import {parseTag} from '../../src/utils/tags';
import {world} from '../fakes/snPluginLib';

const warns = (p: number) => world.note().pages[p].filter((e: any) => parseTag(e.userData).kind === 'warn');

let point: {x: number; y: number};
beforeEach(async () => {
  freshWorld();
  invalidateAllLoadedPages();
  (global as any).alert = () => {};
  const id = await defineTerm(0);
  await insertReference(2, id);
  // Reference point, read while the note still has its record.
  await ensurePageLoaded(world.currentFile, 2);
  point = (() => {
    for (let y = 0; y < 1872; y += 4) for (let x = 0; x < 1404; x += 4) {
      const e = hitTest(2, x, y);
      // Middle of the reference's ink side (left of its padding dot).
      if (e) return {x: Math.round(e.screenLeft + (e.screenRight - e.screenLeft) / 3), y: Math.round((e.screenTop + e.screenBottom) / 2)};
    }
    throw new Error('no reference');
  })();
  invalidateAllLoadedPages();
  // Rename: same content under a new path, which has no record.
  world.notes.set('/note/renamed.note', world.note());
  world.notes.delete('/note/test.note');
  world.currentFile = '/note/renamed.note';
});

async function tap() {
  world.currentPage = 2;
  await onMotionDown();
  await onMotionUp(point.x, point.y);
}

async function waitForMode(mode: string, ms = 2000): Promise<boolean> {
  const end = Date.now() + ms;
  while (getPickerState().mode !== mode && Date.now() < end) await new Promise(r => setTimeout(r, 5));
  return getPickerState().mode === mode;
}

test('a tap before any button adds no ⚠ and no message', async () => {
  await tap();
  expect(await waitForMode('message')).toBe(false);
  expect(warns(2)).toHaveLength(0);
});

test('after Terms recovers the record, the same tap goes to the term', async () => {
  await tap();
  await ensureHealthy(world.currentFile);
  await tap();
  expect(await waitForMode('highlight')).toBe(true);
  expect(warns(2)).toHaveLength(0);
  dismissHighlight();
  await waitForMode('idle');
});
