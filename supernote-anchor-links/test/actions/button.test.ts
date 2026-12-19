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

test('pressing Anchor during another operation shows the Busy notice, which goes by itself (REQ-620)', async () => {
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
  const p = handleAnchorButton();
  await until(() => getPickerState().mode === 'choice');
  chooseOperation('linkThere');
  await p;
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
