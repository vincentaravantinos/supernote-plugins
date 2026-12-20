// Finding anchors in the note. Nothing is stored outside the note: an
// anchor is its tagged content (SL_A:<id> on strokes, text boxes, shapes —
// CR-003) and its ⊙ (SL_M:<id>:<page>:<nums>).
//
// A device copy-paste duplicates the tags (CORNER_CASES: "Copy-pasting tagged
// content by hand"), so several *instances* can share one id. The original
// is the one whose content still carries the numbers the ⊙ recorded: a pasted
// copy gets new numInPage values, the original keeps its own across saves and
// restarts (PLAN.md step 2 spike, 2026-12-19; uuids change on every read and
// can't be used). REQ-540/550.
import {LOG, ELEMENT_TYPES} from '../constants';
import {parseTag} from '../utils/tags';
import {getPageSizeOrDefault, contentScreenRect} from '../utils/elementSerializer';
import {getElements} from './resolve';
import {PluginFileAPI} from 'sn-plugin-lib';

export interface Instance {
  id: string;
  page: number;
  content: any[];          // the anchor's own content on this page (any type)
  mark: any | null;        // its ⊙ TEXT element, if any
  recorded: {page: number; nums: number[]} | null; // what the ⊙ says
}

const sameSet = (a: number[], b: number[]) =>
  a.length === b.length && a.every(n => b.includes(n));

const nums = (els: any[]) => els.map(e => e.numInPage as number);

// The anchor id an element belongs to (content or ⊙), or null. Links are
// never content: they carry our own link tag and follow their strokes.
export function anchorIdOf(el: any): string | null {
  const t = parseTag(el?.userData);
  if (t.kind === 'anchor' && el?.type !== ELEMENT_TYPES.LINK) return t.id;
  if (t.kind === 'mark' && el?.type === ELEMENT_TYPES.TEXT) return t.id;
  return null;
}

// What of a selection can be a spot's content: everything but ⊙ marks,
// links and our links' padding dots (CR-003).
export function isContent(el: any): boolean {
  if (!el || el.type === ELEMENT_TYPES.LINK) return false;
  const k = parseTag(el.userData).kind;
  return k !== 'mark' && k !== 'pad' && k !== 'link';
}

export const isAnchorElement = (el: any) => anchorIdOf(el) !== null;

// How many anchor instances a selection touches: per id, one per ⊙ selected
// (a pasted copy brings its own ⊙), at least one. REQ-120.
export function instanceCount(selection: any[]): number {
  const marks = new Map<string, number>();
  for (const el of selection) {
    const id = anchorIdOf(el);
    if (!id) continue;
    const isMark = parseTag(el.userData).kind === 'mark';
    marks.set(id, (marks.get(id) ?? 0) + (isMark ? 1 : 0));
  }
  let n = 0;
  for (const m of marks.values()) n += Math.max(1, m);
  return n;
}

function markRecord(mark: any): {page: number; nums: number[]} | null {
  const t = parseTag(mark?.userData);
  return t.kind === 'mark' && t.page >= 0 && t.nums.length > 0 ? {page: t.page, nums: t.nums} : null;
}

// Splits one page's elements into anchor instances (all ids, or only `onlyId`).
// With several ⊙ of one id on the page, the ⊙ whose recorded numbers are all
// present takes those strokes; every other stroke goes to the nearest of
// the other ⊙s.
export async function instancesOnPage(filePath: string, page: number, els: any[], onlyId?: string): Promise<Instance[]> {
  const contentById = new Map<string, any[]>();
  const marksById = new Map<string, any[]>();
  for (const el of els) {
    const id = anchorIdOf(el);
    if (!id || (onlyId && id !== onlyId)) continue;
    const map = parseTag(el.userData).kind === 'anchor' ? contentById : marksById;
    map.set(id, [...(map.get(id) ?? []), el]);
  }
  const out: Instance[] = [];
  const ids = new Set([...contentById.keys(), ...marksById.keys()]);
  for (const id of ids) {
    const strokes = contentById.get(id) ?? [];
    const marks = marksById.get(id) ?? [];
    if (marks.length <= 1) {
      out.push({id, page, content: strokes, mark: marks[0] ?? null, recorded: marks[0] ? markRecord(marks[0]) : null});
      continue;
    }
    const groups = new Map<any, any[]>(marks.map(m => [m, []]));
    let rest = strokes;
    const present = nums(strokes);
    const owner = marks.find(m => {
      const r = markRecord(m);
      return r && r.page === page && r.nums.every(n => present.includes(n));
    });
    if (owner) {
      const r = markRecord(owner)!;
      groups.set(owner, strokes.filter(s => r.nums.includes(s.numInPage)));
      rest = strokes.filter(s => !r.nums.includes(s.numInPage));
    }
    // Strokes beyond the original's own belong to the copies' ⊙s.
    const others = owner ? marks.filter(m => m !== owner) : marks;
    const pageSize = await getPageSizeOrDefault(filePath, page);
    for (const s of rest) {
      const box = await contentScreenRect([s], pageSize);
      if (!box) continue;
      const cy = (box.top + box.bottom) / 2;
      let best: any = others[0];
      let bestD = Infinity;
      for (const m of others) {
        const r = m.textBox?.textRect;
        if (!r) continue;
        const d = Math.abs(r.left - box.right) + Math.abs((r.top + r.bottom) / 2 - cy);
        if (d < bestD) { bestD = d; best = m; }
      }
      groups.get(best)!.push(s);
    }
    for (const [m, s] of groups) out.push({id, page, content: s, mark: m, recorded: markRecord(m)});
  }
  return out;
}

// The original, for certain: its content is exactly the recorded ones on the
// recorded page. No other instance can match both.
export function isOriginalHere(inst: Instance): boolean {
  return !!inst.recorded && inst.recorded.page === inst.page
    && inst.content.length > 0 && sameSet(inst.recorded.nums, nums(inst.content));
}

export type FindResult =
  | {status: 'found'; inst: Instance; heal: boolean}  // heal: its ⊙ no longer matches (moved)
  | {status: 'gone'}
  | {status: 'inconclusive'};

// Where anchor `id` is now. The hint page first; else the whole note, page
// by page (REQ-500, REQ-610 via onPage). A failed read makes "gone"
// inconclusive — never guessed (TermDefinition B-052).
export async function findAnchor(
  filePath: string,
  id: string,
  hintPage: number,
  onPage?: (page: number, total: number) => void,
): Promise<FindResult> {
  const hint: any = hintPage >= 0 ? await getElements(filePath, hintPage) : null;
  if (hint?.success) {
    const here = (await instancesOnPage(filePath, hintPage, hint.result ?? [], id)).find(isOriginalHere);
    if (here) return {status: 'found', inst: here, heal: false};
  }
  const totalRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  if (!totalRes?.success) return {status: 'inconclusive'};
  const total: number = totalRes.result;
  const all: Instance[] = [];
  let readFailed = false;
  for (let p = 0; p < total; p++) {
    onPage?.(p, total);
    const res: any = await getElements(filePath, p);
    if (!res?.success) { readFailed = true; continue; }
    const insts = (await instancesOnPage(filePath, p, res.result ?? [], id)).filter(i => i.content.length > 0);
    const sure = insts.find(isOriginalHere);
    if (sure) return {status: 'found', inst: sure, heal: false};
    all.push(...insts);
  }
  // Moved (cut and pasted, or pages added before it): numbers or page no
  // longer match the ⊙. One whose numbers still match wins.
  const byNums = all.filter(i => i.recorded && sameSet(i.recorded.nums, nums(i.content)));
  if (byNums.length === 1) return {status: 'found', inst: byNums[0], heal: true};
  if (all.length === 1) return {status: 'found', inst: all[0], heal: true};
  if (all.length > 1) {
    // Cut, pasted and copied before the plugin saw it: no way to tell.
    console.warn(`${LOG} findAnchor: ${all.length} copies of ${id}, none recognisably the original — taking the first`);
    return {status: 'found', inst: all[0], heal: false};
  }
  return readFailed ? {status: 'inconclusive'} : {status: 'gone'};
}

// The instance of the page that the selection touches.
export function instanceOfSelection(insts: Instance[], selection: any[]): Instance | null {
  const sel = new Set(nums(selection));
  return insts.find(i => i.content.some(s => sel.has(s.numInPage)) || (i.mark && sel.has(i.mark.numInPage))) ?? null;
}

export const sameInstance = (a: Instance, b: Instance) =>
  a.id === b.id && a.page === b.page && nums(a.content).some(n => nums(b.content).includes(n));

// REQ-100: the selection's content (⊙, links and padding dots aside) is
// empty or exactly `inst`'s own content. Numbers compared as read before any save (SDK_DOC: a save with a
// lasso open can renumber it).
export function isUnchanged(inst: Instance, selection: any[]): boolean {
  const rest = nums(selection.filter(el => isContent(el) && el?.numInPage !== inst.mark?.numInPage));
  return rest.length === 0 || sameSet(rest, nums(inst.content));
}
