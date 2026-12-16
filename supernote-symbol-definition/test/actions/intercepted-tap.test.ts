// REQ-120/REQ-121 (TC-021): a reference tap whose arrival can't be
// confirmed, or whose term can't be checked at all.
import {freshWorld, defineTerm, insertReference, eraseTerm} from '../helpers/scenario';
import {onMotionDown, onMotionUp} from '../../src/index';
import {ensurePageLoaded, hitTest, invalidateAllLoadedPages} from '../../src/logic/refRectCache';
import {getPickerState, dismissMessage} from '../../src/logic/pickerBridge';
import {parseTag} from '../../src/utils/tags';
import {world, PluginFileAPI} from '../fakes/snPluginLib';

let termId: string;
beforeEach(async () => {
  freshWorld();
  invalidateAllLoadedPages();
  termId = await defineTerm(0);
  await insertReference(2, termId);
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

const warns = (p: number) => world.note().pages[p].filter((e: any) => parseTag(e.userData).kind === 'warn');

async function tapReference(): Promise<void> {
  const {x, y} = await referencePoint(2);
  world.currentPage = 2;
  await onMotionDown();
  await onMotionUp(x, y);
}

test('REQ-120: term gone, arrival not confirmed → marked, message makes no claim about where', async () => {
  eraseTerm(0, termId);
  world.jumpLatencyReads = 100000; // never lands
  await tapReference();
  expect(await waitForMode('message')).toBe(true);
  const msg = getPickerState().message;
  dismissMessage();
  await waitForMode('idle');
  expect(msg).toMatch(/no longer exists/);
  expect(msg).not.toMatch(/taken to|used to be/);
  expect(warns(2)).toHaveLength(1);
});

test('REQ-121: the term\'s page can\'t be read → no marker, no message', async () => {
  world.jumpLatencyReads = 100000; // the tap was caught elsewhere: never lands
  const real = PluginFileAPI.getElements;
  const reads: number[] = [];
  const spy = jest.spyOn(PluginFileAPI, 'getElements').mockImplementation(async (page: number, path: string) => {
    reads.push(page);
    return page === 0 ? {success: false, error: {code: -1, message: 'read failed (injected)'}} as any : real(page, path);
  });
  try {
    await tapReference();
    await new Promise(r => setTimeout(r, 300));
  } finally { spy.mockRestore(); }
  expect(reads).toContain(0);                 // the term's page was checked…
  expect(getPickerState().mode).toBe('idle'); // …and nothing shows
  expect(warns(2)).toHaveLength(0);
});
