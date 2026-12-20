// The Anchor button end to end: busy notice (REQ-620), permission refusal
// (REQ-810), a pasted copy as an anchor of its own (REQ-550).
import {world} from '../fakes/snPluginLib';
import {freshWorld, makeAnchor, copyPaste, writeInk, anchorStrokes, marks, links, idOf} from '../helpers/scenario';
import {handleAnchorButton} from '../../src/index';
import {acquireBusy, releaseBusy} from '../../src/logic/busy';
import {getPickerState, chooseOperation, dismissMessage} from '../../src/logic/pickerBridge';
import {startLink, clearPendingLink} from '../../src/logic/linkActions';
import {parseTag} from '../../src/utils/tags';
import {MSG} from '../../src/logic/refusals';

jest.setTimeout(20000);
beforeEach(() => { freshWorld(); clearPendingLink(); });
const until = async (ok: () => boolean) => { for (let i = 0; i < 200 && !ok(); i++) await new Promise(r => setTimeout(r, 10)); };

test('pressing Spot during another operation shows the Busy notice, which goes by itself (REQ-620)', async () => {
  jest.useFakeTimers();
  const t = acquireBusy() as number;
  await handleAnchorButton();
  expect(getPickerState().mode).toBe('notice');
  expect(getPickerState().message).toBe(MSG.busy);
  jest.advanceTimersByTime(2000);
  expect(getPickerState().mode).toBe('idle');
  releaseBusy(t);
  jest.useRealTimers();
});

test('permission not granted: cancelled, nothing written, plugin still usable (REQ-800/810)', async () => {
  world.permissions.set('plugin.permission.FILE:WRITE', 0);
  world.requestAnswer = 0;
  world.currentPage = 1;
  world.lasso = [writeInk(1, 3000, 3000)];
  await handleAnchorButton();
  expect(world.calls).toContain('requestPermission:plugin.permission.FILE:WRITE');
  expect(anchorStrokes(1)).toHaveLength(0);
  world.requestAnswer = 1;
  const p = handleAnchorButton();
  await until(() => getPickerState().mode === 'choice');
  chooseOperation('create');
  await p;
  expect(anchorStrokes(1)).toHaveLength(1);
});

test('Link there on a pasted copy: the copy becomes its own anchor; the original keeps its id (REQ-550)', async () => {
  const id = await makeAnchor(1);
  await copyPaste(1, 2, id);
  const src = writeInk(3, 3000, 3000);
  await startLink(world.currentFile, 3, [src]);
  world.currentPage = 2;
  world.lasso = [...anchorStrokes(2, id), ...marks(2, id)];
  await handleAnchorButton(); // unchanged copy: Link there is the only op (REQ-100/110)
  const copyIds = new Set(anchorStrokes(2).map(idOf));
  expect(copyIds.size).toBe(1);
  const copyId = [...copyIds][0];
  expect(copyId).not.toBe(id);
  expect(anchorStrokes(1, id)).toHaveLength(2);
  const l = links(3)[0];
  expect((parseTag(l.userData) as any).id).toBe(copyId);
  expect(l.link.destPage).toBe(2);
});

test('Link to anchor shows its guidance (REQ-400)', async () => {
  world.currentPage = 1;
  world.lasso = [writeInk(1, 3000, 3000)];
  const p = handleAnchorButton();
  await until(() => getPickerState().mode === 'choice');
  chooseOperation('link');
  await until(() => getPickerState().mode === 'message');
  expect(getPickerState().message).toBe(MSG.linkGuidance);
  dismissMessage();
  await p;
});

// Refusals decided before any pop-up opens must still be shown (REQ-120/130/140).
describe('refusals from the button are shown', () => {
  const pressAndSee = async () => {
    world.calls.length = 0;
    const p = handleAnchorButton();
    await until(() => getPickerState().mode === 'message');
    const shown = {mode: getPickerState().mode, message: getPickerState().message, viewShown: world.calls.includes('showPluginView')};
    dismissMessage();
    await p;
    return shown;
  };
  test('two spots lassoed (REQ-120)', async () => {
    const a = await makeAnchor(1);
    const b = await makeAnchor(1, 6000, 6000);
    world.currentPage = 1;
    world.lasso = [...anchorStrokes(1, a), ...marks(1, a), ...anchorStrokes(1, b), ...marks(1, b)];
    expect(await pressAndSee()).toEqual({mode: 'message', message: MSG.oneAnchor, viewShown: true});
  });
  test('a spot with a text box: Redefine runs directly and takes the text box in (REQ-100, REQ-020)', async () => {
    const a = await makeAnchor(1);
    world.currentPage = 1;
    const t = world.addText(1, {left: 300, top: 400, right: 460, bottom: 450});
    world.lasso = [...anchorStrokes(1, a), ...marks(1, a), t];
    await handleAnchorButton();
    expect(world.note().pages[1].filter((e: any) => e.type === 500 && e.userData === `SL_A:${a}`)).toHaveLength(1);
  });
  // Reference: the note as it was before the press.
  const snapshot = (page: number) => JSON.stringify(world.note().pages[page]);
  test('a spot lassoed exactly as it is: nothing to do, note unchanged (REQ-100, REQ-140)', async () => {
    const a = await makeAnchor(1);
    world.currentPage = 1;
    world.lasso = [...anchorStrokes(1, a), ...marks(1, a)];
    const before = snapshot(1);
    expect(await pressAndSee()).toEqual({mode: 'message', message: MSG.nothingToDo, viewShown: true});
    expect(snapshot(1)).toBe(before);
  });
  test("only a spot's ⊙ lassoed: nothing to do, note unchanged (REQ-100, REQ-140)", async () => {
    const a = await makeAnchor(1);
    world.currentPage = 1;
    world.lasso = [...marks(1, a)];
    const before = snapshot(1);
    expect(await pressAndSee()).toEqual({mode: 'message', message: MSG.nothingToDo, viewShown: true});
    expect(snapshot(1)).toBe(before);
  });
  test('part of a spot lassoed: Redefine still runs (REQ-100)', async () => {
    const a = await makeAnchor(1);
    world.currentPage = 1;
    world.lasso = [anchorStrokes(1, a)[0], ...marks(1, a)];
    await handleAnchorButton();
    expect(anchorStrokes(1, a)).toHaveLength(1);
  });
  test('empty lasso', async () => {
    world.currentPage = 1;
    world.lasso = [];
    expect(await pressAndSee()).toEqual({mode: 'message', message: MSG.noSelection, viewShown: true});
  });
});
