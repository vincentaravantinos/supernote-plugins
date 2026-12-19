// Create and redefine an anchor (REQ-200–220, REQ-300–310). Both rewrite the
// lassoed strokes as tagged copies in place, then put the ⊙ right of them.
// Write order from TermDefinition: copies first, verified, originals deleted
// only once every copy landed (B-102); the ink never moves (B-096); save
// before writing and between a delete and an insert (B-079).
import {PluginCommAPI, PluginFileAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {buildAnchorTag, buildMarkTag, makeAnchorId, parseTag} from '../utils/tags';
import {buildStroke, buildMarkEl, getPageSizeOrDefault, markFitsRight, serializedScreenRect, serializeStroke} from '../utils/elementSerializer';
import {SerializedStroke} from '../model/types';
import {MSG} from './refusals';
import {insertCopies} from './insertCopies';
import {getElements, getElementsUntil} from './resolve';
import {reloadNote} from './reload';
import {Instance} from './anchors';
import {invalidatePage} from './tapCache';

const isStroke = (el: any) => el?.type === ELEMENT_TYPES.STROKE;

export interface WriteResult { message: string | null; id: string }

// The anchor `id` becomes exactly the lassoed strokes (`selection`); strokes
// of `old` left out stay on the page as plain ink (REQ-310). `old` = the
// instance being redefined, or null for a new anchor.
export async function writeAnchor(
  filePath: string,
  page: number,
  id: string,
  selection: any[],
  old: Instance | null,
): Promise<WriteResult> {
  const chosen = selection.filter(isStroke);
  const chosenNums = new Set(chosen.map(e => e.numInPage as number));
  const leftOut = (old?.strokes ?? []).filter(s => !chosenNums.has(s.numInPage));

  const ser = async (els: any[]) => (await Promise.all(els.map(serializeStroke)));
  const anchorData = await ser(chosen);
  const plainData = await ser(leftOut);
  const fail = (message: string): WriteResult => ({message, id});
  if (chosen.length === 0 || [...anchorData, ...plainData].some(s => s === null)) return fail(MSG.inkNotCopied);

  const pageSize = await getPageSizeOrDefault(filePath, page);
  const rect = serializedScreenRect(anchorData as SerializedStroke[], pageSize);
  if (!rect || !markFitsRight(rect, pageSize)) return fail(MSG.rightEdge);                   // REQ-220

  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  const beforeRes: any = await getElements(filePath, page);
  if (!beforeRes?.success) return fail(MSG.inkKept);
  const before: any[] = beforeRes.result ?? [];
  const beforeNums = new Set(before.map(e => e.numInPage as number));

  const copies: any[] = [];
  for (const d of anchorData) {
    const el = await buildStroke(d!, page, buildAnchorTag(id), {x: 0, y: 0}, pageSize);
    if (!el) return fail(MSG.inkNotCopied);
    copies.push(el);
  }
  for (const d of plainData) {
    const el = await buildStroke(d!, page, '', {x: 0, y: 0}, pageSize);
    if (!el) return fail(MSG.inkNotCopied);
    copies.push(el);
  }
  const isOwn = (el: any) => isStroke(el) && parseTag(el.userData).kind === 'anchor' && (parseTag(el.userData) as any).id === id;
  const isPlain = (el: any) => isStroke(el) && !el.userData;
  const groups = [{matches: isOwn, copies: anchorData.length}];
  if (plainData.length > 0) groups.push({matches: isPlain, copies: plainData.length});
  const landed = await insertCopies(filePath, page, copies, groups, before);
  if (!landed.every(Boolean)) {
    // Take back whatever landed: only new numbers, so the user's ink stays.
    const res: any = await getElements(filePath, page);
    const stray = res?.success ? (res.result ?? []).filter((e: any) => !beforeNums.has(e.numInPage)) : [];
    if (stray.length > 0) await PluginFileAPI.deleteElements(filePath, page, stray.map((e: any) => e.numInPage));
    return fail(MSG.inkKept);
  }

  // Originals: the lassoed strokes, the old anchor's left-out strokes, its ⊙,
  // and any link that covered one of them (it would point at nothing).
  const gone = new Set<number>([...chosenNums, ...leftOut.map(s => s.numInPage as number)]);
  const staleLinks = before.filter(e => e?.type === ELEMENT_TYPES.LINK && (e.link?.controlTrailNums ?? []).some((n: number) => gone.has(n)));
  const toDelete = [...gone, ...(old?.mark ? [old.mark.numInPage] : []), ...staleLinks.map(e => e.numInPage)];
  await PluginFileAPI.deleteElements(filePath, page, toDelete);
  await PluginNoteAPI.saveCurrentNote();

  // The ⊙ records the new strokes' numbers (anchors.ts).
  const after: any = await getElementsUntil(filePath, page, els => els.filter(e => isOwn(e) && !beforeNums.has(e.numInPage)).length >= anchorData.length);
  const newNums = after?.success ? (after.result ?? []).filter((e: any) => isOwn(e) && !beforeNums.has(e.numInPage)).map((e: any) => e.numInPage) : [];
  const mark = await buildMarkEl(buildMarkTag(id, page, newNums), rect, page, pageSize);
  if (mark) {
    const res: any = await PluginFileAPI.insertElements(filePath, page, [mark]);
    if (!res?.success) console.error(`${LOG} writeAnchor: ⊙ insert failed id=${id} page=${page}`, res);
  }
  invalidatePage(page);
  await reloadNote();
  console.log(`${LOG} writeAnchor: id=${id} page=${page} strokes=${newNums.join(',')} leftOut=${leftOut.length}`);
  return {message: null, id};
}

// REQ-200
export function createAnchor(filePath: string, page: number, selection: any[]): Promise<WriteResult> {
  return writeAnchor(filePath, page, makeAnchorId(), selection, null);
}

// REQ-300/310. A pasted copy is an anchor of its own (REQ-550): redefining it
// gives it a new id, so the original's links stay with the original.
export function redefineAnchor(filePath: string, page: number, selection: any[], inst: Instance, isOriginal: boolean): Promise<WriteResult> {
  return writeAnchor(filePath, page, isOriginal ? inst.id : makeAnchorId(), selection, inst);
}

// A moved anchor's ⊙ still records its old page/numbers: rewrite it with
// the current ones, so the next lookup finds it at once.
export async function healMark(filePath: string, inst: Instance): Promise<void> {
  const nums = inst.strokes.map(s => s.numInPage as number);
  const pageSize = await getPageSizeOrDefault(filePath, inst.page);
  const data = (await Promise.all(inst.strokes.map(serializeStroke))).filter((s): s is SerializedStroke => s !== null);
  const rect = serializedScreenRect(data, pageSize);
  if (!rect) return;
  const mark = await buildMarkEl(buildMarkTag(inst.id, inst.page, nums), rect, inst.page, pageSize);
  if (!mark) return;
  if (inst.mark?.textBox?.textRect) mark.textBox.textRect = {...inst.mark.textBox.textRect}; // keep where it is
  await PluginNoteAPI.saveCurrentNote();
  if (inst.mark) {
    await PluginFileAPI.deleteElements(filePath, inst.page, [inst.mark.numInPage]);
    await PluginNoteAPI.saveCurrentNote();
  }
  const res: any = await PluginFileAPI.insertElements(filePath, inst.page, [mark]);
  if (!res?.success) console.error(`${LOG} healMark: insert failed id=${inst.id} page=${inst.page}`, res);
  console.log(`${LOG} healMark: id=${inst.id} page=${inst.page} nums=${nums.join(',')}`);
}
