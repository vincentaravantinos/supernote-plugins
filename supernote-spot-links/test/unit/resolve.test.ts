// B-002: JS timers don't fire while the tablet is idle (SDK_DOC.md §6) — a
// re-read wait built on one ends only at the next touch. Here timers are
// frozen (never advanced): only a timer-free wait completes.
import {world} from '../fakes/snPluginLib';
import {freshWorld, makeAnchor, marks} from '../helpers/scenario';
import {ensurePageLoaded, hitTestMark, invalidateAll} from '../../src/logic/tapCache';
import {getElementsUntil} from '../../src/logic/resolve';

beforeEach(() => { freshWorld(); invalidateAll(); });
afterEach(() => { jest.useRealTimers(); });

const freezeTimers = () => jest.useFakeTimers({doNotFake: ['Date', 'setImmediate', 'nextTick', 'queueMicrotask']});

// Resolves to the promise's value, or 'held' if it is still pending after
// ~2 s of real time.
async function settledOrHeld<T>(p: Promise<T>): Promise<T | 'held'> {
  let out: T | 'held' = 'held';
  let done = false;
  p.then(v => { out = v; done = true; });
  const until = Date.now() + 2000;
  while (!done && Date.now() < until) await new Promise(r => setImmediate(r));
  return out;
}

test('a tap right after a reload loads the page without any timer firing', async () => {
  const id = await makeAnchor(1);
  world.currentPage = 1;
  world.writtenSinceRead.add(1);
  world.emptyNextReads = 2;                        // the host is still reloading
  freezeTimers();
  expect(await settledOrHeld(ensurePageLoaded(world.currentFile, 1))).not.toBe('held');
  const r = marks(1, id)[0].textBox.textRect;
  expect(hitTestMark(1, (r.left + r.right) / 2, (r.top + r.bottom) / 2)).not.toBeNull();
});

test('re-reads stop when the shown page changes (no read during a page turn)', async () => {
  await makeAnchor(1);
  world.currentPage = 1;
  world.writtenSinceRead.add(1);
  world.emptyNextReads = 10;
  world.hostJump = {page: 2, at: Date.now() + 50}; // the user turns the page
  world.calls = [];
  const res: any = await getElementsUntil(world.currentFile, 1, all => all.length > 0, 6, 300);
  expect(res.result).toEqual([]);
  expect(world.calls.filter(c => c === 'getElements:1').length).toBe(1);
});

test('a read lost to another plugin is re-read before the link turns the page', async () => {
  const id = await makeAnchor(1);
  world.currentPage = 1;
  world.lostNextReads = 1;                         // another plugin took the temp file
  world.hostJump = {page: 0, at: Date.now() + 100}; // the native link jumps soon after
  await ensurePageLoaded(world.currentFile, 1);
  const r = marks(1, id)[0].textBox.textRect;
  expect(hitTestMark(1, (r.left + r.right) / 2, (r.top + r.bottom) / 2)).not.toBeNull();
});
