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

test('an empty read right after arriving on the page is not kept (SDK_DOC.md §3)', async () => {
  const id = await makeAnchor(1);
  world.currentPage = 1;
  world.writtenSinceRead.add(1);
  world.emptyNextReads = 2;                        // the host is still reloading
  expect(await tapMark(1, marks(1, id)[0])).not.toBeNull();
});

test('a page that reads empty is read again on the next tap', async () => {
  const id = await makeAnchor(2);
  world.currentPage = 1;
  await ensurePageLoaded(world.currentFile, 1);   // really empty: nothing kept
  await copyPaste(2, 1, id);                       // the tablet's own paste: no plugin write
  expect(await tapMark(1, marks(1, id)[0])).not.toBeNull();
});
