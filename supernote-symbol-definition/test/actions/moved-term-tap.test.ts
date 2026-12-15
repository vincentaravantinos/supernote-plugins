// CR-062/063 (REQ-030/032/035/131/135): tapping a reference whose term was
// moved by hand goes straight to the term's new page with the spotlight,
// and repairs every reference to that term, not just the tapped one.
import {freshWorld, defineTerm, insertReference, moveTermByHand, termLinks} from '../helpers/scenario';
import {onMotionDown, onMotionUp} from '../../src/index';
import {ensurePageLoaded, hitTest, invalidateAllLoadedPages} from '../../src/logic/refRectCache';
import {getPickerState, dismissHighlight, dismissMessage} from '../../src/logic/pickerBridge';
import {world} from '../fakes/snPluginLib';

let termId: string;
beforeEach(async () => {
  freshWorld(5);
  invalidateAllLoadedPages();
  termId = await defineTerm(0);
  await insertReference(2, termId);
  await insertReference(3, termId);
  moveTermByHand(0, 1, termId);
  invalidateAllLoadedPages();
});

async function referencePoint(page: number): Promise<{x: number; y: number}> {
  await ensurePageLoaded(world.currentFile, page);
  for (let y = 0; y < 1872; y += 4) for (let x = 0; x < 1404; x += 4) {
    if (hitTest(page, x, y)) { invalidateAllLoadedPages(); return {x, y}; }
  }
  throw new Error(`no reference on page ${page}`);
}

async function waitForMode(mode: string, ms = 3000): Promise<boolean> {
  const end = Date.now() + ms;
  while (getPickerState().mode !== mode && Date.now() < end) await new Promise(r => setTimeout(r, 5));
  return getPickerState().mode === mode;
}

// The tablet follows the reference's (stale) link to the old page first.
async function tapReferenceOn(page: number, hostJumpTo: number): Promise<void> {
  const {x, y} = await referencePoint(page);
  world.currentPage = page;
  await onMotionDown();
  world.hostJump = {page: hostJumpTo, at: Date.now() + 240}; // B-092: ~240 ms after the lift
  await onMotionUp(x, y);
}

test('goes to the term\'s new page and shows the spotlight, no message', async () => {
  await tapReferenceOn(2, 0);
  expect(await waitForMode('highlight')).toBe(true);
  expect(world.currentPage).toBe(1);
  dismissHighlight();
  await waitForMode('idle');
});

test('every reference to the term now links to its new page', async () => {
  await tapReferenceOn(2, 0);
  await waitForMode('highlight');
  dismissHighlight();
  await waitForMode('idle');
  expect(termLinks(2, termId).map(l => l.destPage)).toEqual([1]);
  expect(termLinks(3, termId).map(l => l.destPage)).toEqual([1]);
});

test('the other reference then goes straight there', async () => {
  await tapReferenceOn(2, 0);
  await waitForMode('highlight');
  dismissHighlight();
  await waitForMode('idle');
  world.calls = [];
  await tapReferenceOn(3, 1);
  expect(await waitForMode('highlight')).toBe(true);
  expect(world.calls).not.toContain('getElements:4'); // no note-wide repair scan (only a scan reads that empty page)
  dismissHighlight();
  await waitForMode('idle');
});

test('jump to the new page not confirmed → the REQ-035 message', async () => {
  world.jumpLatencyReads = 100000;
  await tapReferenceOn(2, 0);
  expect(await waitForMode('message')).toBe(true);
  expect(getPickerState().message).toMatch(/Couldn't confirm arrival/);
  dismissMessage();
  await waitForMode('idle');
});
