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
import {getElements} from './resolve';
import {reloadNote} from './reload';
import {Instance, instancesOnPage, instanceOfSelection} from './anchors';
import {invalidatePage} from './tapCache';

const isStroke = (el: any) => el?.type === ELEMENT_TYPES.STROKE;

export interface WriteResult { message: string | null; id: string }

// B-007: the save below can commit the lasso as moved — the host rewrites
// the lassoed elements under new numbers (~1 px off), and the next insert
// reuses the freed numbers. So nothing read before that save (lasso, `old`)
// is used to write or delete: each element is matched onto the page as read
// after it, by tag and shape.
// Points are compared as a fraction of each element's own EMR space (lasso
// and page reads needn't share one, B-077), read through the SDK accessor.
const TOLERANCE = 0.005; // of the page, ≈7 px
const TOLERANCE_PX = 7;
const tagKey = (el: any) => { const t: any = parseTag(el?.userData); return `${t.kind}:${t.id ?? ''}`; };
type Shape = {type: number; tag: string; pts?: Array<{x: number; y: number}>; rect?: any};
async function shapeOf(el: any): Promise<Shape> {
  const base = {type: el?.type, tag: tagKey(el)};
  if (el?.type !== ELEMENT_TYPES.STROKE) return {...base, rect: el?.textBox?.textRect};
  const d = await serializeStroke(el);
  if (!d || d.points.length === 0 || !d.srcMaxX || !d.srcMaxY) return base;
  return {...base, pts: d.points.map(q => ({x: q.x / d.srcMaxX, y: q.y / d.srcMaxY}))};
}
function sameShape(a: any, b: any): boolean {
  if (a.type !== b.type || a.tag !== b.tag) return false;
  if (a.type === ELEMENT_TYPES.STROKE) {
    if (!a.pts || !b.pts || a.pts.length !== b.pts.length) return false;
    return a.pts.every((q: any, i: number) => Math.abs(q.x - b.pts[i].x) <= TOLERANCE && Math.abs(q.y - b.pts[i].y) <= TOLERANCE);
  }
  if (!a.rect || !b.rect) return false;
  return (['left', 'top', 'right', 'bottom'] as const).every(k => Math.abs(a.rect[k] - b.rect[k]) <= TOLERANCE_PX);
}
// Each of `els` (with `shapes`, read while they were still readable) as it
// is on `page` now, or null if one can't be found.
async function currentOf(els: any[], shapes: Shape[], page: any[]): Promise<any[] | null> {
  // Only same type and tag are read point by point (each read is a host call).
  const keys = new Set(shapes.map(sh => `${sh.type}|${sh.tag}`));
  const cands = await Promise.all(page.filter(e => keys.has(`${e?.type}|${tagKey(e)}`)).map(async e => ({el: e, shape: await shapeOf(e)})));
  const used = new Set<any>();
  const out: any[] = [];
  for (const [i, el] of els.entries()) {
    const want = shapes[i];
    const same = cands.filter(c => !used.has(c) && sameShape(want, c.shape));
    const hit = same.find(c => c.el.numInPage === el.numInPage) ?? same[0];
    if (!hit) {
      console.error(`${LOG} currentOf: no match for #${el?.numInPage} type=${el?.type} tag=${want.tag} pts=${want.pts?.length ?? '-'} first=${JSON.stringify(want.pts?.[0] ?? want.rect ?? null)}`);
      return null;
    }
    used.add(hit);
    out.push(hit.el);
  }
  return out;
}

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
  const fail = (message: string): WriteResult => ({message, id});
  const ser = async (els: any[]) => (await Promise.all(els.map(serializeStroke)));
  const pageSize = await getPageSizeOrDefault(filePath, page);

  // Early refusals, on the lasso as read (nothing written yet).
  const lassoed = selection.filter(isStroke);
  const lassoData = await ser(lassoed);
  if (lassoed.length === 0 || lassoData.some(s => s === null)) return fail(MSG.inkNotCopied);
  const lassoRect = serializedScreenRect(lassoData as SerializedStroke[], pageSize);
  if (!lassoRect || !markFitsRight(lassoRect, pageSize)) return fail(MSG.rightEdge);            // REQ-220
  // Read now: lassoed elements may not be readable once the lasso is gone.
  const lassoShapes = await Promise.all(lassoed.map(shapeOf));

  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  const beforeRes: any = await getElements(filePath, page);
  if (!beforeRes?.success) return fail(MSG.inkKept);
  const before: any[] = beforeRes.result ?? [];
  const beforeNums = new Set(before.map(e => e.numInPage as number));

  // Everything below works on the page as it is now (B-007).
  const chosen = await currentOf(lassoed, lassoShapes, before);
  if (!chosen) { console.error(`${LOG} writeAnchor: lassoed ink not found after save id=${id} page=${page}`); return fail(MSG.inkKept); }
  let now: Instance | null = null;
  if (old) {
    const insts = await instancesOnPage(filePath, page, before, old.id);
    now = instanceOfSelection(insts, chosen);
    if (!now || (old.mark && !now.mark)) { console.error(`${LOG} writeAnchor: spot not found after save id=${old.id} page=${page}`); return fail(MSG.inkKept); }
  }
  const chosenNums = new Set(chosen.map(e => e.numInPage as number));
  const leftOut = (now?.strokes ?? []).filter(s => !chosenNums.has(s.numInPage));

  const anchorData = await ser(chosen);
  const plainData = await ser(leftOut);
  if ([...anchorData, ...plainData].some(s => s === null)) return fail(MSG.inkNotCopied);
  const rect = serializedScreenRect(anchorData as SerializedStroke[], pageSize);
  if (!rect || !markFitsRight(rect, pageSize)) return fail(MSG.rightEdge);                        // REQ-220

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
  const takeBack = async () => {
    // Only new numbers, so the user's ink stays.
    const res: any = await getElements(filePath, page);
    const stray = res?.success ? (res.result ?? []).filter((e: any) => !beforeNums.has(e.numInPage)) : [];
    if (stray.length > 0) await PluginFileAPI.deleteElements(filePath, page, stray.map((e: any) => e.numInPage));
  };
  if (!landed.every(Boolean)) { await takeBack(); return fail(MSG.inkKept); }

  // The new strokes' numbers, read before the delete (the ⊙ records them).
  const afterIns: any = await getElements(filePath, page);
  const newNums: number[] = afterIns?.success ? (afterIns.result ?? []).filter((e: any) => isOwn(e) && !beforeNums.has(e.numInPage)).map((e: any) => e.numInPage) : [];
  if (newNums.length !== anchorData.length) {
    console.error(`${LOG} writeAnchor: new strokes not found id=${id} page=${page} found=${newNums.join(',')} — keeping the originals`);
    await takeBack();
    return fail(MSG.inkKept);
  }

  // Originals: the lassoed strokes, the old anchor's left-out strokes, its ⊙,
  // and any link that covered one of them (it would point at nothing).
  const gone = new Set<number>([...chosenNums, ...leftOut.map(s => s.numInPage as number)]);
  const staleLinks = before.filter(e => e?.type === ELEMENT_TYPES.LINK && (e.link?.controlTrailNums ?? []).some((n: number) => gone.has(n)));
  const toDelete = [...gone, ...(now?.mark ? [now.mark.numInPage] : []), ...staleLinks.map(e => e.numInPage)];
  await PluginFileAPI.deleteElements(filePath, page, toDelete);
  await PluginNoteAPI.saveCurrentNote();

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
