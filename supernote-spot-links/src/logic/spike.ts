// [CR-003 SPIKE] Throwaway: does userData set by modifyElements stick on
// every element type, survive restart / cut+paste / copy+paste, and can a
// plugin see another plugin's userData? Remove before implementing.
import {PluginCommAPI, PluginFileAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {getElements} from './resolve';
import {reloadNote} from './reload';
import {serializeStroke, getPageSizeOrDefault} from '../utils/elementSerializer';
import {PointUtils} from 'sn-plugin-lib';

const S = `${LOG} [SPIKE]`;
const TYPE: Record<number, string> = {
  [ELEMENT_TYPES.STROKE]: 'stroke', [ELEMENT_TYPES.PICTURE]: 'picture',
  [ELEMENT_TYPES.TEXT]: 'text', [ELEMENT_TYPES.LINK]: 'link', [ELEMENT_TYPES.GEO]: 'geo',
};
const tname = (el: any) => TYPE[el?.type] ?? `type${el?.type}`;
const ud = (el: any) => ('userData' in (el ?? {}) ? JSON.stringify(el.userData) : '<absent>');

// Everything but what changes on a move/re-read; position-free for strokes.
// Stroke points are lazy accessors, not arrays: drain them via serializeStroke.
async function fingerprint(el: any): Promise<string> {
  try {
    if (el?.type === ELEMENT_TYPES.STROKE) {
      const d = await serializeStroke(el);
      const pts = d?.points ?? [];
      const p0 = pts[0] ?? {x: 0, y: 0};
      return `stroke:${pts.length}:` + pts.slice(0, 8).map(p => `${p.x - p0.x},${p.y - p0.y}`).join(';');
    }
    const skip = new Set(['numInPage', 'uuid', 'cache', 'userData', 'pageNum', 'textRect', 'rect', 'points', 'x', 'y']);
    const strip = (v: any): any => (v && typeof v === 'object' && !Array.isArray(v))
      ? Object.fromEntries(Object.entries(v).filter(([k]) => !skip.has(k)).map(([k, w]) => [k, strip(w)]))
      : v;
    return `${tname(el)}:` + JSON.stringify(strip(el));
  } catch (e) {
    console.log(`${S} fingerprint failed ${tname(el)} num=${el?.numInPage}`, e);
    return `err:${Math.random()}`;
  }
}

function dump(where: string, el: any): void {
  const extra: any = {};
  for (const k of Object.keys(el ?? {})) {
    if (['stroke', 'points', 'pressures'].includes(k)) continue;
    extra[k] = el[k];
  }
  console.log(`${S} ${where} ${tname(el)} num=${el?.numInPage} userData=${ud(el)} keys=${Object.keys(el ?? {}).join(',')}`);
  if (el?.type !== ELEMENT_TYPES.STROKE) console.log(`${S} ${where} ${tname(el)} num=${el?.numInPage} full=${JSON.stringify(extra).slice(0, 1500)}`);
}

async function readBack(filePath: string, page: number, num: number): Promise<any> {
  const r: any = await PluginFileAPI.getElement(filePath, page, num);
  return r?.success ? r.result : null;
}

// A stroke's own EMR scale (maxX/maxY) can differ from the page's; modify
// writes it back at page scale without rescaling, so the stroke moves.
// Rescale its points to the page first (as buildStroke does).
async function toPageScale(filePath: string, page: number, el: any): Promise<void> {
  if (el?.type !== ELEMENT_TYPES.STROKE) return;
  const ps = await getPageSizeOrDefault(filePath, page);
  const pmx = PointUtils.getRealMaxX(ps), pmy = PointUtils.getRealMaxY(ps);
  const d = await serializeStroke(el);
  console.log(`${S} scale stroke num=${el.numInPage} own=${el.maxX}x${el.maxY} page=${pmx}x${pmy} p0=${JSON.stringify(d?.points[0])}`);
  if (!d || !(el.maxX > 0 && el.maxY > 0) || (el.maxX === pmx && el.maxY === pmy)) return;
  const sx = pmx / el.maxX, sy = pmy / el.maxY;
  const pts = d.points.map(p => ({x: Math.round(p.x * sx), y: Math.round(p.y * sy)}));
  await el.stroke.points.setRange(0, pts.length, pts);
  el.maxX = pmx; el.maxY = pmy;
}

async function logAfter(filePath: string, page: number, num: number): Promise<void> {
  const back = await readBack(filePath, page, num);
  if (back?.type !== ELEMENT_TYPES.STROKE) return;
  const d = await serializeStroke(back);
  console.log(`${S} after stroke num=${num} own=${back.maxX}x${back.maxY} p0=${JSON.stringify(d?.points[0])}`);
}

// Batched, as the real code will be (SDK_DOC §1): one modify for all
// non-link elements, one for the link(s), one reload, then read back. One
// call + reload per element stacked up the host queue (PendingQueue timeout
// → current page -1, 2026-12-20).
async function tagAll(filePath: string, page: number, els: any[], tagOf: (e: any) => string): Promise<string[]> {
  for (const e of els) { await toPageScale(filePath, page, e); e.userData = tagOf(e); }
  const groups = [els.filter(e => e.type !== ELEMENT_TYPES.LINK), els.filter(e => e.type === ELEMENT_TYPES.LINK)];
  let missing = els;
  for (let attempt = 0; attempt < 3 && missing.length > 0; attempt++) {
    for (const g of groups) {
      const todo = g.filter(e => missing.includes(e));
      if (todo.length === 0) continue;
      const res: any = await PluginFileAPI.modifyElements(filePath, page, todo);
      console.log(`${S} modify batch n=${todo.length} types=${todo.map(tname).join(',')} attempt=${attempt} res=${JSON.stringify(res)}`);
    }
    await reloadNote();
    const cur: any = await PluginCommAPI.getCurrentPageNum();
    console.log(`${S} after reload currentPage=${JSON.stringify(cur)}`);
    const r: any = await getElements(filePath, page);
    const back: any[] = r?.success ? (r.result ?? []) : [];
    const tags = new Set(back.map(e => e.userData));
    missing = missing.filter(e => !tags.has(e.userData));
    for (const b of back.filter(e => e.type === ELEMENT_TYPES.STROKE && typeof e.userData === 'string' && e.userData.startsWith('SPIKE:')).slice(0, 3)) {
      const d = await serializeStroke(b);
      console.log(`${S} after stroke num=${b.numInPage} tag=${b.userData} own=${b.maxX}x${b.maxY} p0=${JSON.stringify(d?.points[0])}`);
    }
    if (missing.length) console.log(`${S} attempt ${attempt}: ${missing.length} tags not read back: ${missing.map(e => `${tname(e)}#${e.numInPage}`).join(',')}`);
  }
  return missing.map(e => `${tname(e)} #${e.numInPage}`);
}

export async function runSpike(filePath: string, page: number, selection: any[]): Promise<string> {
  try { return await runSpikeBody(filePath, page, selection); } catch (e: any) {
    console.error(`${S} CRASH`, e, e?.stack);
    return `Spike crashed: ${String(e?.message ?? e)}`;
  }
}

async function runSpikeBody(filePath: string, page: number, selection: any[]): Promise<string> {
  console.log(`${S} ===== page=${page} lassoed=${selection.length}`);
  selection.forEach(el => dump('lasso', el));
  const alreadyTagged = selection.length > 0 && selection.every(el => typeof el?.userData === 'string' && el.userData.startsWith('SPIKE:'));

  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();
  const res: any = await getElements(filePath, page);
  const page_: any[] = res?.success ? (res.result ?? []) : [];
  console.log(`${S} page read success=${!!res?.success} elements=${page_.length} types=${page_.map(tname).join(',')}`);
  page_.forEach(el => dump('page', el));

  // Resolve each lassoed element after the save: by number, and by fingerprint.
  const resolved: any[] = [];
  for (const el of selection) {
    const byNum = page_.filter(p => p.numInPage === el.numInPage && p.type === el.type);
    const fpEl = await fingerprint(el);
    const byFp: any[] = [];
    for (const p of page_) if (p.type === el.type && (await fingerprint(p)) === fpEl) byFp.push(p);
    console.log(`${S} resolve ${tname(el)} lassoNum=${el.numInPage} byNum=${byNum.map(p => p.numInPage)} byFingerprint=${byFp.map(p => p.numInPage)}`);
    if (byFp.length === 1) resolved.push(byFp[0]);
    else if (byNum.length === 1) resolved.push(byNum[0]);
  }

  const summary: string[] = [];
  const count = (els: any[]) => {
    const m = new Map<string, number>();
    els.forEach(e => m.set(tname(e), (m.get(tname(e)) ?? 0) + 1));
    return [...m].map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
  };
  summary.push(`Lassoed: ${count(selection)}. Resolved after save: ${resolved.length}/${selection.length}.`);

  if (alreadyTagged) {
    summary.push('Read only (already tagged): ' + resolved.map(e => `${tname(e)} #${e.numInPage}=${e.userData}`).join('; '));
  } else {
    const foreign = resolved.filter(e => e.userData && !String(e.userData).startsWith('SPIKE:'));
    if (foreign.length) summary.push('Other data seen, left alone: ' + foreign.map(e => `${tname(e)}=${String(e.userData).slice(0, 20)}`).join('; '));
    const stamp = Date.now().toString(36);
    const todo = resolved.filter(e => !foreign.includes(e));
    const failed = await tagAll(filePath, page, todo, e => `SPIKE:${stamp}:${tname(e)}:${e.numInPage}`);
    const ok = todo.length - failed.length;
    summary.push(`Tagged ${ok}/${todo.length}.` + (failed.length ? ` Failed: ${failed.join(', ')}.` : ''));
  }
  const msg = summary.join('\n');
  console.log(`${S} RESULT ${msg.replace(/\n/g, ' | ')}`);
  return msg;
}
