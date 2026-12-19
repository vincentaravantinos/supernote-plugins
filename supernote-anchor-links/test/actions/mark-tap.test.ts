// Tapping an anchor's ⚓ spotlights that anchor in place (Follow a link or
// show an anchor: REQ-510/520). Reference: the ⚓ elements on the fake page.
import {world} from '../fakes/snPluginLib';
import {freshWorld, makeAnchor, copyPaste, marks} from '../helpers/scenario';
import {ensurePageLoaded, hitTestMark, invalidateAll} from '../../src/logic/tapCache';
import {showAnchor} from '../../src/index';

jest.setTimeout(20000);
beforeEach(() => { freshWorld(); invalidateAll(); });

async function tapMark(page: number, m: any) {
  const r = m.textBox.textRect;
  await ensurePageLoaded(world.currentFile, page);
  return hitTestMark(page, (r.left + r.right) / 2, (r.top + r.bottom) / 2);
}

test('a tap inside the ⚓ hits it; a tap beside it does not', async () => {
  const id = await makeAnchor(1);
  const m = marks(1, id)[0];
  expect(await tapMark(1, m)).toMatchObject({anchorId: id, markNum: m.numInPage});
  expect(hitTestMark(1, m.textBox.textRect.right + 50, m.textBox.textRect.bottom + 50)).toBeNull();
});

test('tapping a ⚓ spotlights its anchor without leaving the page (REQ-510/520)', async () => {
  const id = await makeAnchor(1);
  await copyPaste(1, 2, id);                       // a copy's ⚓ shows the copy
  world.currentPage = 2;
  const hit = await tapMark(2, marks(2, id)[0]);
  expect(hit).not.toBeNull();
  const {getPickerState, dismissHighlight} = require('../../src/logic/pickerBridge');
  const done = showAnchor(world.currentFile, 2, hit!);
  for (let i = 0; i < 100 && getPickerState().mode !== 'highlight'; i++) await new Promise(r => setTimeout(r, 20));
  expect(getPickerState().mode).toBe('highlight');
  expect(getPickerState().highlightRects).toHaveLength(1);
  dismissHighlight();
  await done;
  expect(world.currentPage).toBe(2);
});
