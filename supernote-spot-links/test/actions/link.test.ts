// REQ-400–450 and following a link (REQ-500/530). Reference: the link
// elements on the fake page, the way the host stores them.
import {world} from '../fakes/snPluginLib';
import {freshWorld, writeInk, makeAnchor, cutPaste, links, els, marks} from '../helpers/scenario';
import {startLink, linkThere, linkStartedIn, clearPendingLink} from '../../src/logic/linkActions';
import {followLink} from '../../src/index';
import {parseTag} from '../../src/utils/tags';
import {MSG} from '../../src/logic/refusals';
import {HOST_LOOKUP_MS} from '../../src/constants';

jest.setTimeout(20000);
beforeEach(() => { freshWorld(); clearPendingLink(); });

// The underline dot each link also covers (REQ-420).
const dots = (page: number) => els(page).filter(e => (parseTag(e.userData) as any).kind === 'pad').map(e => e.numInPage);
const linkTo = (page: number) => links(page).map(l => ({id: (parseTag(l.userData) as any).id, dest: l.link.destPage, nums: [...l.link.controlTrailNums].sort()}));

test('Link to anchor, then Link there: a link on the user\'s own strokes (REQ-400/410)', async () => {
  const id = await makeAnchor(1);
  const src = writeInk(2, 3000, 3000);
  const srcPoints = JSON.stringify(src.stroke.points._data);
  expect(await startLink(world.currentFile, 2, [src])).toBe(MSG.linkGuidance);
  expect(linkStartedIn(world.currentFile)).toBe(true);
  expect(linkStartedIn('/other.note')).toBe(false);
  world.currentPage = 1;
  expect(await linkThere(world.currentFile, id, 1)).toBeNull();
  expect(dots(2)).toHaveLength(1);
  expect(linkTo(2)).toEqual([{id, dest: 1, nums: [src.numInPage, ...dots(2)].sort()}]);
  expect(JSON.stringify(els(2).find(e => e.numInPage === src.numInPage).stroke.points._data)).toBe(srcPoints);
  expect(linkStartedIn(world.currentFile)).toBe(false);
});

test('relinking replaces the old link; only the latest started link is completed (REQ-410/430)', async () => {
  const a1 = await makeAnchor(1);
  const a2 = await makeAnchor(3);
  const inkA = writeInk(2, 3000, 3000), inkB = writeInk(2, 6000, 3000);
  await startLink(world.currentFile, 2, [inkA]);
  await startLink(world.currentFile, 2, [inkB]);
  await linkThere(world.currentFile, a1, 1);
  expect(linkTo(2)).toEqual([{id: a1, dest: 1, nums: [inkB.numInPage, ...dots(2)].sort()}]);
  await startLink(world.currentFile, 2, [inkB]);
  await linkThere(world.currentFile, a2, 3);
  expect(dots(2)).toHaveLength(1); // the dot is reused, not added again
  expect(linkTo(2)).toEqual([{id: a2, dest: 3, nums: [inkB.numInPage, ...dots(2)].sort()}]);
});

test('relinking from a lasso of linked ink (strokes, dot and the link itself) replaces the link (REQ-410)', async () => {
  const a1 = await makeAnchor(1);
  const a2 = await makeAnchor(3);
  const ink = writeInk(2, 3000, 3000);
  await startLink(world.currentFile, 2, [ink]);
  await linkThere(world.currentFile, a1, 1);
  const lasso = els(2).filter(e => e.numInPage === ink.numInPage || dots(2).includes(e.numInPage) || e.type === 600);
  expect(lasso.some(e => e.type === 600)).toBe(true);
  expect(await startLink(world.currentFile, 2, lasso)).toBe(MSG.linkGuidance);
  await linkThere(world.currentFile, a2, 3);
  expect(dots(2)).toHaveLength(1);
  expect(linkTo(2)).toEqual([{id: a2, dest: 3, nums: [ink.numInPage, ...dots(2)].sort()}]);
});

test('link ink erased meanwhile → refused, nothing written (REQ-440)', async () => {
  const id = await makeAnchor(1);
  const src = writeInk(2, 3000, 3000);
  await startLink(world.currentFile, 2, [src]);
  world.note().pages[2] = [];
  expect(await linkThere(world.currentFile, id, 1)).toBe(MSG.linkInkGone);
  expect(links(2)).toHaveLength(0);
});

test('following a link to a moved anchor goes to its page and repoints the link (REQ-500)', async () => {
  const id = await makeAnchor(1);
  const src = writeInk(2, 3000, 3000);
  await startLink(world.currentFile, 2, [src]);
  await linkThere(world.currentFile, id, 1);
  await cutPaste(1, 3, id);
  world.currentPage = 2;
  world.hostJump = {page: 1, at: 0}; // the native link still goes to page 1
  const {getPickerState, dismissHighlight} = require('../../src/logic/pickerBridge');
  const done = followLink(world.currentFile, 2, {anchorId: id, destPage: 1, strokeNums: [src.numInPage]});
  for (let i = 0; i < 100 && getPickerState().mode !== 'highlight'; i++) await new Promise(r => setTimeout(r, 20));
  expect(getPickerState().mode).toBe('highlight'); // REQ-510
  dismissHighlight();
  await done;
  expect(world.currentPage).toBe(3);
  expect(linkTo(2)).toEqual([{id, dest: 3, nums: [src.numInPage]}]);
  const t: any = parseTag(marks(3, id)[0].userData);
  expect(t.page).toBe(3); // ⊙ healed
});

test('write refused: following a link to a moved anchor still spotlights it and changes nothing (B-011)', async () => {
  const id = await makeAnchor(1);
  const src = writeInk(2, 3000, 3000);
  await startLink(world.currentFile, 2, [src]);
  await linkThere(world.currentFile, id, 1);
  await cutPaste(1, 3, id);
  const markBefore = marks(3, id).map(m => m.userData);
  const linkBefore = linkTo(2);
  world.permissions.set('plugin.permission.FILE:WRITE', 0);
  world.currentPage = 2;
  world.hostJump = {page: 1, at: 0};
  const {getPickerState, dismissHighlight} = require('../../src/logic/pickerBridge');
  const done = followLink(world.currentFile, 2, {anchorId: id, destPage: 1, strokeNums: [src.numInPage]});
  for (let i = 0; i < 100 && getPickerState().mode !== 'highlight'; i++) await new Promise(r => setTimeout(r, 20));
  expect(getPickerState().mode).toBe('highlight');
  dismissHighlight();
  await done;
  expect(world.currentPage).toBe(3);
  expect(linkTo(2)).toEqual(linkBefore); // link kept, not repointed
  expect(linkBefore[0].dest).toBe(1);
  expect(marks(3, id).map(m => m.userData)).toEqual(markBefore);      // ⊙ kept as it was
});

test('following a link whose anchor is gone says so (REQ-530)', async () => {
  const {getPickerState, dismissMessage} = require('../../src/logic/pickerBridge');
  const id = await makeAnchor(1);
  world.note().pages[1] = [];
  world.currentPage = 2;
  const done = followLink(world.currentFile, 2, {anchorId: id, destPage: 1, strokeNums: [1]});
  for (let i = 0; i < 50 && getPickerState().mode !== 'message'; i++) await new Promise(r => setTimeout(r, 20));
  expect(getPickerState().message).toBe(MSG.anchorGone);
  dismissMessage();
  await done;
});

// B-015: in a renamed note the link still names the old path; the tablet
// looks it up (~1.6 s on-device) before jumping. Jumping ourselves meanwhile
// crashes the Note app.
async function followAndDismiss(hit: any): Promise<void> {
  const {getPickerState, dismissHighlight} = require('../../src/logic/pickerBridge');
  const done = followLink(world.currentFile, 2, hit);
  for (let i = 0; i < 100 && getPickerState().mode !== 'highlight'; i++) await new Promise(r => setTimeout(r, 20));
  expect(getPickerState().mode).toBe('highlight'); // REQ-510
  dismissHighlight();
  await done;
}

test('renamed note: a link naming the old path waits for the tablet\'s own jump, never jumps itself (REQ-710)', async () => {
  const id = await makeAnchor(1);
  const src = writeInk(2, 3000, 3000);
  world.currentPage = 2;
  world.hostJump = {page: 1, at: Date.now() + 300}; // late: lookup of the old path
  world.calls = [];
  await followAndDismiss({anchorId: id, destPage: 1, strokeNums: [src.numInPage], destPath: '/note/old-name.note'});
  expect(world.calls.filter(c => c.startsWith('jumpToPage'))).toEqual([]);
  expect(world.currentPage).toBe(1);
});

test('same path, the tablet doesn\'t follow the link: we still jump ourselves', async () => {
  const id = await makeAnchor(1);
  const src = writeInk(2, 3000, 3000);
  world.currentPage = 2;
  world.calls = [];
  await followAndDismiss({anchorId: id, destPage: 1, strokeNums: [src.numInPage], destPath: world.currentFile});
  expect(world.calls).toContain('jumpToPage:1');
  expect(world.currentPage).toBe(1);
});

test('copied note: the tablet asks which note and doesn\'t jump in time → we step aside: no jump, no write, no spotlight (REQ-710)', async () => {
  const {setHostLookupMs} = require('../../src/logic/highlightManager');
  const {getPickerState} = require('../../src/logic/pickerBridge');
  const id = await makeAnchor(1);
  const src = writeInk(2, 3000, 3000);
  await cutPaste(1, 3, id); // a repair would be due if we went on
  world.currentPage = 2;
  world.calls = [];
  setHostLookupMs(200);
  try {
    await followLink(world.currentFile, 2, {anchorId: id, destPage: 1, strokeNums: [src.numInPage], destPath: '/note/original.note'});
  } finally { setHostLookupMs(HOST_LOOKUP_MS); }
  expect(world.calls.filter(c => /^(jumpToPage|insert|modify|delete|replace|reload)/i.test(c))).toEqual([]);
  expect(world.currentPage).toBe(2);
  expect(getPickerState().mode).not.toBe('highlight');
});

// B-016: the tablet's question sits under our view while we wait.
test('copied note: "Working…" is gone within about 3 s, so the tablet\'s question can be answered', async () => {
  const {getPickerState} = require('../../src/logic/pickerBridge');
  const id = await makeAnchor(1);
  const src = writeInk(2, 3000, 3000);
  world.currentPage = 2;
  const start = Date.now();
  await followLink(world.currentFile, 2, {anchorId: id, destPage: 1, strokeNums: [src.numInPage], destPath: '/note/original.note'});
  expect(Date.now() - start).toBeLessThan(4000);
  expect(getPickerState().mode).toBe('idle');
});
