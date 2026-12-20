// "Link to anchor" then "Link there" (REQ-400–450). The link is a native
// stroke link over the user's own strokes, which are never rewritten; the
// anchor id rides on the link element itself.
import {PluginCommAPI, PluginFileAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {parseTag, buildPadTag} from '../utils/tags';
import {serializeStrokes, strokesBoundingBoxEMR, buildPaddingDotEl, getPageSizeOrDefault} from '../utils/elementSerializer';
import {buildStrokeLinkEl} from '../utils/strokeLink';
import {MSG} from './refusals';
import {getElements, getElementsUntil} from './resolve';
import {invalidatePage} from './tapCache';

interface PendingLink { filePath: string; page: number; nums: number[] }

// Only the latest "Link to anchor" counts (REQ-430). In memory: a started
// link isn't required to survive a restart.
let _pending: PendingLink | null = null;

export const linkStartedIn = (filePath: string) => _pending !== null && _pending.filePath === filePath;
export const pendingLink = () => _pending;
export function clearPendingLink(): void { _pending = null; }

// REQ-090/400/450. Only handwriting can be made a link for now: the SDK has
// no link over a picture, and its text link makes new linked text rather
// than linking an existing text box (design review, 2026-12-17).
export async function startLink(filePath: string, page: number, selection: any[]): Promise<string> {
  try { await PluginCommAPI.setLassoBoxState(2); } catch {}
  // A lasso of linked ink also returns its link (B-004): relinking replaces
  // it (REQ-410), so it is neither refused nor part of the new link.
  const content = selection.filter(el => el?.type !== ELEMENT_TYPES.LINK);
  if (content.some(el => el?.type !== ELEMENT_TYPES.STROKE)) return MSG.failed; // classify offers Link for handwriting only (REQ-090)
  _pending = {filePath, page, nums: content.map(el => el.numInPage as number)};
  console.log(`${LOG} startLink: page=${page} strokes=${_pending.nums.join(',')}`);
  return MSG.linkGuidance;                                                                    // REQ-400
}

const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every(n => b.includes(n));
const isLink = (el: any) => el?.type === ELEMENT_TYPES.LINK;
const covers = (el: any, nums: number[]) => (el.link?.controlTrailNums ?? []).some((n: number) => nums.includes(n));

function linkedTo(els: any[], nums: number[], anchorId: string, destPage: number): boolean {
  const links = els.filter(el => isLink(el) && covers(el, nums));
  return links.length === 1 && (() => {
    const t = parseTag(links[0].userData);
    return t.kind === 'link' && t.id === anchorId && links[0].link?.destPage === destPage
      && sameSet(links[0].link?.controlTrailNums ?? [], nums);
  })();
}

// The one place that writes links. Handles the tablet's quirks once
// (copied from TermDefinition's refLinks, CR-058):
//  - one link per stroke (513): links over these strokes go first, then a
//    save and a re-read to see them gone (B-079);
//  - an insert right after a delete lands nothing unless saved between;
//  - links written on a page other than the one shown stay invisible until
//    the note is reopened unless saved after;
//  - reported success can't be trusted: read back, retry once.
export async function writeLink(filePath: string, page: number, nums: number[], anchorId: string, destPage: number): Promise<boolean> {
  const curRes: any = await PluginCommAPI.getCurrentPageNum();
  const otherPage = !(curRes?.success && curRes.result === page);
  for (let attempt = 0; attempt < 2; attempt++) {
    await PluginNoteAPI.saveCurrentNote();
    const res: any = await getElements(filePath, page);
    if (!res?.success) continue;
    const els: any[] = res.result ?? [];
    if (linkedTo(els, nums, anchorId, destPage)) return true;
    const old = els.filter(el => isLink(el) && covers(el, nums));
    if (old.length > 0) {
      await PluginFileAPI.deleteElements(filePath, page, old.map(el => el.numInPage));
      await PluginNoteAPI.saveCurrentNote();
      const gone: any = await getElementsUntil(filePath, page, all => !all.some(el => isLink(el) && covers(el, nums)));
      if (!gone?.success || (gone.result ?? []).some((el: any) => isLink(el) && covers(el, nums))) continue;
    }
    const link = await buildStrokeLinkEl(filePath, page, destPage, nums, anchorId);
    if (!link) continue;
    const ins: any = await PluginFileAPI.insertElements(filePath, page, [link]);
    if (otherPage) await PluginNoteAPI.saveCurrentNote();
    if (!ins?.success) console.warn(`${LOG} writeLink: insert reported failure page=${page}`, ins);
    const check: any = await getElementsUntil(filePath, page, all => linkedTo(all, nums, anchorId, destPage));
    invalidatePage(page);
    if (check?.success && linkedTo(check.result ?? [], nums, anchorId, destPage)) return true;
  }
  console.error(`${LOG} writeLink: could not link page=${page} strokes=${nums.join(',')} → ${anchorId}@${destPage}`);
  return false;
}

// REQ-410/440: link the started link's strokes to `anchorId` on `destPage`.
export async function linkThere(filePath: string, anchorId: string, destPage: number): Promise<string | null> {
  const p = _pending;
  if (!p || p.filePath !== filePath) return null;
  const res: any = await getElements(filePath, p.page);
  if (!res?.success) return MSG.failed;
  const present = (res.result ?? []).filter((el: any) => el?.type === ELEMENT_TYPES.STROKE).map((el: any) => el.numInPage);
  if (!p.nums.every(n => present.includes(n))) { _pending = null; return MSG.linkInkGone; }  // REQ-440
  const sel = (res.result ?? []).filter((el: any) => el?.type === ELEMENT_TYPES.STROKE && p.nums.includes(el.numInPage));
  let nums = p.nums;
  // Relinking reuses the dot: the one in the lasso, else the old link's.
  const isPad = (el: any) => el?.type === ELEMENT_TYPES.STROKE && parseTag(el.userData).kind === 'pad';
  if (!sel.some(isPad)) {
    const oldDots = (res.result ?? [])
      .filter((el: any) => isLink(el) && covers(el, p.nums))
      .flatMap((l: any) => (res.result ?? []).filter((el: any) => isPad(el) && (l.link?.controlTrailNums ?? []).includes(el.numInPage)))
      .map((el: any) => el.numInPage as number);
    const dot = oldDots.length > 0 ? oldDots[0] : await addPaddingDot(filePath, p.page, sel);
    if (dot !== null) nums = [...nums, dot];
  }
  const ok = await writeLink(filePath, p.page, nums, anchorId, destPage);
  if (!ok) return MSG.failed;
  _pending = null;
  return null;
}

// Inserts the underline-widening dot next to `strokes`; returns its
// numInPage, or null (the link then works, with a shorter underline).
async function addPaddingDot(filePath: string, page: number, strokes: any[]): Promise<number | null> {
  if (strokes.length === 0) return null;
  const pageSize = await getPageSizeOrDefault(filePath, page);
  const bbox = strokesBoundingBoxEMR(await serializeStrokes(strokes), pageSize);
  if (!bbox) return null;
  const tag = buildPadTag();
  const dot = await buildPaddingDotEl(bbox, pageSize, {thickness: strokes[0].thickness ?? 1, layerNum: strokes[0].layerNum ?? 0, penType: strokes[0].stroke?.penType ?? 10}, page, tag);
  if (!dot) return null;
  await PluginNoteAPI.saveCurrentNote();
  await PluginFileAPI.insertElements(filePath, page, [dot]);
  await PluginNoteAPI.saveCurrentNote();
  const res: any = await getElementsUntil(filePath, page, all => all.some((el: any) => el?.userData === tag));
  const found = (res?.result ?? []).find((el: any) => el?.userData === tag);
  if (!found) console.warn(`${LOG} addPaddingDot: dot not found page=${page}`);
  return found ? found.numInPage : null;
}
