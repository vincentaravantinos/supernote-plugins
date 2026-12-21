// Create and redefine an anchor (REQ-200–230, REQ-300–310). CR-003: the
// lassoed content — strokes, text boxes, shapes — is tagged in place with
// one batched modifyElements (tagContent), never deleted or re-inserted, so
// links over it keep working and nothing shifts. Then the ⊙ goes right of
// it. Save before writing and between a delete and an insert (B-079).
import {PluginCommAPI, PluginFileAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {buildAnchorTag, buildMarkTag, makeAnchorId, parseTag} from '../utils/tags';
import {buildMarkEl, getPageSizeOrDefault, markFitsRight, serializeStroke, contentScreenRect, toPageScale} from '../utils/elementSerializer';
import {PageSize} from '../model/types';
import {MSG} from './refusals';
import {getElements, getElementsUntil} from './resolve';
import {reloadNote} from './reload';
import {Instance, instancesOnPage, instanceOfSelection, isContent} from './anchors';
import {invalidatePage} from './tapCache';

export interface WriteResult { message: string | null; id: string }

// B-007: the save below can commit the lasso as moved — the host rewrites
// the lassoed elements under new numbers (~1 px off), and the next insert
// reuses the freed numbers. Tagging renumbers strokes too (CR-003 spike).
// So nothing read before a write is used to write: each element is matched
// onto the page as read after it, by shape (and tag, where it must not
// have changed).
// Points are compared as a fraction of each element's own EMR space (lasso
// and page reads needn't share one, B-077), read through the SDK accessor.
const TOLERANCE = 0.005; // of the page, ≈7 px
const TOLERANCE_PX = 7;
const tagKey = (el: any) => { const t: any = parseTag(el?.userData); return `${t.kind}:${t.id ?? ''}`; };
type Shape = {type: number; tag: string; pts?: Array<{x: number; y: number}>; rect?: any};
async function shapeOf(el: any): Promise<Shape> {
  const base = {type: el?.type, tag: tagKey(el)};
  if (el?.type === ELEMENT_TYPES.TEXT) return {...base, rect: el?.textBox?.textRect};
  if (el?.type === ELEMENT_TYPES.GEO) return {...base, pts: (el.geometry?.points ?? []).map((q: any) => ({x: q.x, y: q.y}))};
  if (el?.type !== ELEMENT_TYPES.STROKE) return base;
  const d = await serializeStroke(el);
  if (!d || d.points.length === 0 || !d.srcMaxX || !d.srcMaxY) return base;
  return {...base, pts: d.points.map(q => ({x: q.x / d.srcMaxX, y: q.y / d.srcMaxY}))};
}
function sameShape(a: Shape, b: Shape, withTag: boolean): boolean {
  if (a.type !== b.type || (withTag && a.tag !== b.tag)) return false;
  if (a.type === ELEMENT_TYPES.STROKE || a.type === ELEMENT_TYPES.GEO) {
    const tol = a.type === ELEMENT_TYPES.GEO ? TOLERANCE_PX : TOLERANCE;
    if (!a.pts || !b.pts || a.pts.length !== b.pts.length) return false;
    return a.pts.every((q, i) => Math.abs(q.x - b.pts![i].x) <= tol && Math.abs(q.y - b.pts![i].y) <= tol);
  }
  if (a.type === ELEMENT_TYPES.TEXT) {
    if (!a.rect || !b.rect) return false;
    return (['left', 'top', 'right', 'bottom'] as const).every(k => Math.abs(a.rect[k] - b.rect[k]) <= TOLERANCE_PX);
  }
  return true; // other types: by type alone, the element's own number breaks ties
}
// Each of `els` (with `shapes`, read while they were still readable) as it
// is on `page` now, or null if one can't be found. A copy of the same
// shape can sit on the page (CR-003 spike): the element's own number wins.
async function currentOf(els: any[], shapes: Shape[], page: any[], withTag = true): Promise<any[] | null> {
  const types = new Set(shapes.map(sh => sh.type));
  const cands = await Promise.all(page.filter(e => types.has(e?.type) && isContent(e)).map(async e => ({el: e, shape: await shapeOf(e)})));
  const used = new Set<any>();
  const out: any[] = [];
  for (const [i, el] of els.entries()) {
    const want = shapes[i];
    const same = cands.filter(c => !used.has(c) && sameShape(want, c.shape, withTag));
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

// One batched write of user content (structure check:
// test/structure/tag-in-place.test.ts). `els[i]` gets `tags[i]`; strokes are
// first brought to page scale (else they move, CR-003 spike). Read back by
// shape, re-sent up to 3 times (SDK_DOC §1: reported success ≠ written).
// Links are never in `els`, so no link shares the call with its strokes
// (SDK_DOC §1, 502). Returns the elements as they are now, or null.
async function tagContent(filePath: string, page: number, els: any[], tags: string[], pageSize: PageSize): Promise<any[] | null> {
  const shapes: Shape[] = [];
  for (const el of els) {
    if (!(await toPageScale(el, pageSize))) return null;
    shapes.push(await shapeOf(el)); // at page scale: what the page will hold
  }
  let cur = els;
  for (let attempt = 0; attempt < 3; attempt++) {
    const todo = cur.map((el, i) => ({el, tag: tags[i]})).filter(x => (x.el.userData ?? '') !== x.tag);
    if (todo.length === 0) return cur;
    for (const x of todo) { x.el.userData = x.tag; x.el.pageNum = page; }
    const res: any = await PluginFileAPI.modifyElements(filePath, page, todo.map(x => x.el));
    if (!res?.success) console.warn(`${LOG} tagContent: modify reported failure page=${page} attempt=${attempt}`, res);
    await reloadNote();
    const read: any = await getElements(filePath, page);
    const now = read?.success ? await currentOf(els, shapes, read.result ?? [], false) : null;
    if (!now) continue;
    cur = now;
    if (cur.every((el, i) => (el.userData ?? '') === tags[i])) return cur;
    console.warn(`${LOG} tagContent: tags not read back yet page=${page} attempt=${attempt}`);
  }
  return null;
}

// The anchor `id` becomes exactly the lassoed content (`selection`, ⊙,
// links and padding dots aside); content of `old` left out stays on the page
// as it was, untagged (REQ-310). `old` = the instance being redefined, or
// null for a new anchor.
export async function writeAnchor(
  filePath: string,
  page: number,
  id: string,
  selection: any[],
  old: Instance | null,
): Promise<WriteResult> {
  const fail = (message: string): WriteResult => ({message, id});
  const pageSize = await getPageSizeOrDefault(filePath, page);

  // Early refusals, on the lasso as read (nothing written yet).
  const lassoed = selection.filter(isContent);
  if (lassoed.length === 0) return fail(MSG.inkNotCopied);
  const lassoRect = await contentScreenRect(lassoed, pageSize);
  if (!lassoRect || !markFitsRight(lassoRect, pageSize)) return fail(MSG.rightEdge);           // REQ-220
  // Read now: lassoed elements may not be readable once the lasso is gone.
  const lassoShapes = await Promise.all(lassoed.map(shapeOf));

  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  const beforeRes: any = await getElements(filePath, page);
  if (!beforeRes?.success) return fail(MSG.inkKept);
  const before: any[] = beforeRes.result ?? [];

  // Everything below works on the page as it is now (B-007).
  const chosen = await currentOf(lassoed, lassoShapes, before);
  if (!chosen) { console.error(`${LOG} writeAnchor: lassoed content not found after save id=${id} page=${page}`); return fail(MSG.inkKept); }
  let now: Instance | null = null;
  if (old) {
    const insts = await instancesOnPage(filePath, page, before, old.id);
    now = instanceOfSelection(insts, chosen);
    if (!now || (old.mark && !now.mark)) { console.error(`${LOG} writeAnchor: spot not found after save id=${old.id} page=${page}`); return fail(MSG.inkKept); }
  }
  const chosenNums = new Set(chosen.map(e => e.numInPage as number));
  const leftOut = (now?.content ?? []).filter(e => !chosenNums.has(e.numInPage));
  const rect = await contentScreenRect(chosen, pageSize);
  if (!rect || !markFitsRight(rect, pageSize)) return fail(MSG.rightEdge);                      // REQ-220

  const els = [...chosen, ...leftOut];
  const was = els.map(e => e.userData ?? '');
  const want = [...chosen.map(() => buildAnchorTag(id)), ...leftOut.map(() => '')];
  const tagged = await tagContent(filePath, page, els, want, pageSize);
  if (!tagged) {
    // Put the old tags back where they were changed (best effort).
    const res: any = await getElements(filePath, page);
    const shapes = await Promise.all(els.map(shapeOf));
    const cur = res?.success ? await currentOf(els, shapes, res.result ?? [], false) : null;
    if (cur) await tagContent(filePath, page, cur, was, pageSize);
    console.error(`${LOG} writeAnchor: tags didn't stick id=${id} page=${page}`);
    return fail(MSG.inkKept);
  }
  const newNums = tagged.slice(0, chosen.length).map(e => e.numInPage as number);

  // The ⊙ records the numbers as they are after tagging (it renumbers strokes).
  if (now?.mark && !(await deleteMark(filePath, page, now.mark))) {
    console.error(`${LOG} writeAnchor: old ⊙ not removed id=${old?.id} page=${page}`);
  }
  const mark = await buildMarkEl(buildMarkTag(id, page, newNums), rect, page, pageSize);
  if (mark) {
    const res: any = await PluginFileAPI.insertElements(filePath, page, [mark]);
    if (!res?.success) console.error(`${LOG} writeAnchor: ⊙ insert failed id=${id} page=${page}`, res);
  }
  invalidatePage(page);
  await reloadNote();
  console.log(`${LOG} writeAnchor: id=${id} page=${page} content=${newNums.join(',')} leftOut=${leftOut.length}`);
  return {message: null, id};
}

// Removes a ⊙ (found by its tag, so renumbering doesn't matter) and reads
// back until it's gone, up to 3 tries (B-013: a delete can report success
// and land nothing). Saves before each delete (SDK_DOC §1: save before a
// write) and after it (else the ⊙ insert that follows lands nothing). An
// empty read is a read mid-reload, not proof (the spot's content is there).
// A pasted copy's ⊙ has the same tag as the original's (B-014): gone means
// one fewer with that tag, and a retry deletes only the one nearest `mark`.
async function deleteMark(filePath: string, page: number, mark: any): Promise<boolean> {
  const tag = mark.userData;
  const isOld = (el: any) => el?.type === mark.type && el?.userData === tag;
  const at = mark.textBox?.textRect;
  const dist = (el: any) => {
    const r = el.textBox?.textRect;
    return at && r ? Math.abs(r.left - at.left) + Math.abs(r.top - at.top) : 0;
  };
  const pre: any = await getElementsUntil(filePath, page, all => all.length > 0);
  const before = pre?.success && (pre.result ?? []).length > 0 ? (pre.result as any[]).filter(isOld).length : null;
  const gone = (left: any[]) => left.length > 0 && (before === null || left.filter(isOld).length < before);
  let nums = [mark.numInPage as number];
  for (let attempt = 0; attempt < 3; attempt++) {
    await PluginNoteAPI.saveCurrentNote();
    await PluginFileAPI.deleteElements(filePath, page, nums);
    await PluginNoteAPI.saveCurrentNote();
    const res: any = await getElementsUntil(filePath, page, gone);
    const left: any[] = res?.success ? (res.result ?? []) : [];
    if (gone(left)) return true;
    const near = left.filter(isOld).sort((a, b) => dist(a) - dist(b))[0];
    nums = [near ? near.numInPage as number : mark.numInPage as number];
    console.warn(`${LOG} deleteMark: ⊙ still there page=${page} attempt=${attempt}`);
  }
  return false;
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
  const nums = inst.content.map(s => s.numInPage as number);
  const pageSize = await getPageSizeOrDefault(filePath, inst.page);
  const rect = await contentScreenRect(inst.content, pageSize);
  if (!rect) return;
  const mark = await buildMarkEl(buildMarkTag(inst.id, inst.page, nums), rect, inst.page, pageSize);
  if (!mark) return;
  if (inst.mark?.textBox?.textRect) mark.textBox.textRect = {...inst.mark.textBox.textRect}; // keep where it is
  if (!inst.mark) await PluginNoteAPI.saveCurrentNote();
  if (inst.mark && !(await deleteMark(filePath, inst.page, inst.mark))) {
    console.error(`${LOG} healMark: old ⊙ not removed id=${inst.id} page=${inst.page}`);
  }
  const res: any = await PluginFileAPI.insertElements(filePath, inst.page, [mark]);
  if (!res?.success) console.error(`${LOG} healMark: insert failed id=${inst.id} page=${inst.page}`, res);
  console.log(`${LOG} healMark: id=${inst.id} page=${inst.page} nums=${nums.join(',')}`);
}
