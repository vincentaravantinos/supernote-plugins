// Per-page tap areas of our links: a finger tap inside one is a link tap.
// The area is exactly what the link covers (TermDefinition B-094): its
// covered strokes, padded. Filled on a page's first tap, dropped when the
// page changes or the plugin writes to it.
import {LOG, ELEMENT_TYPES} from '../constants';
import {parseTag} from '../utils/tags';
import {strokesScreenRect, getPageSizeOrDefault} from '../utils/elementSerializer';
import {getElementsUntil} from './resolve';

export interface LinkHit {
  anchorId: string;
  destPage: number;
  linkNum: number;         // the link element's numInPage
  strokeNums: number[];    // the strokes it covers
  left: number; top: number; right: number; bottom: number;
}

export interface MarkHit {
  anchorId: string;
  markNum: number;         // the ⊙'s numInPage
  left: number; top: number; right: number; bottom: number;
}

const _cache = new Map<number, LinkHit[]>();
const _marks = new Map<number, MarkHit[]>();

export function hitTest(page: number, x: number, y: number): LinkHit | null {
  for (const e of _cache.get(page) ?? []) {
    if (x >= e.left && x <= e.right && y >= e.top && y <= e.bottom) return e;
  }
  return null;
}

// A tap on an anchor's ⊙ (Follow a link or show an anchor).
export function hitTestMark(page: number, x: number, y: number): MarkHit | null {
  for (const e of _marks.get(page) ?? []) {
    if (x >= e.left && x <= e.right && y >= e.top && y <= e.bottom) return e;
  }
  return null;
}

export function invalidatePage(page: number): void { console.log(`${LOG} [B-005] tapCache invalidate page=${page}`); _cache.delete(page); _marks.delete(page); }
export function invalidateAll(): void { console.log(`${LOG} [B-005] tapCache invalidateAll`); _cache.clear(); _marks.clear(); }

// [B-005] diagnostic: what the cache holds for a page.
export function describePage(page: number): string {
  const l = _cache.get(page);
  if (!l) return 'cache=none';
  return `links=[${l.map(e => `${e.anchorId}#${e.linkNum}(${e.left},${e.top},${e.right},${e.bottom})`).join(' ')}] marks=${(_marks.get(page) ?? []).length}`;
}

export async function ensurePageLoaded(filePath: string, page: number): Promise<void> {
  if (_cache.has(page)) return;
  // Right after a page change or a reload the host can report success with
  // an empty page (SDK_DOC.md §3; seen on-device after following a link):
  // re-read briefly, and never keep an empty read — a page with an anchor
  // or a link is never empty.
  const res: any = await getElementsUntil(filePath, page, all => all.length > 0, 4, 200);
  if (!res?.success || (res.result ?? []).length === 0) {
    console.log(`${LOG} [B-005] tapCache fill skipped page=${page} success=${res?.success} n=${(res?.result ?? []).length}`);
    if (!res?.success) console.warn(`${LOG} tapCache: read failed page=${page} — will retry on next tap`, res);
    return;
  }
  const els: any[] = res.result ?? [];
  const entries: LinkHit[] = [];
  const pageSize = await getPageSizeOrDefault(filePath, page);
  for (const el of els) {
    if (el?.type !== ELEMENT_TYPES.LINK) continue;
    const t = parseTag(el.userData);
    if (t.kind !== 'link') continue;
    const strokeNums: number[] = el.link?.controlTrailNums ?? [];
    const strokes = els.filter(s => s?.type === ELEMENT_TYPES.STROKE && strokeNums.includes(s.numInPage));
    const box = await strokesScreenRect(strokes, pageSize, 300);
    if (!box) continue;
    entries.push({anchorId: t.id, destPage: el.link?.destPage ?? -1, linkNum: el.numInPage, strokeNums, ...box});
  }
  const markEntries: MarkHit[] = [];
  for (const el of els) {
    const t = parseTag(el?.userData);
    const r = el?.textBox?.textRect;
    if (el?.type !== ELEMENT_TYPES.TEXT || t.kind !== 'mark' || !r) continue;
    markEntries.push({anchorId: t.id, markNum: el.numInPage, left: r.left, top: r.top, right: r.right, bottom: r.bottom});
  }
  _marks.set(page, markEntries);
  _cache.set(page, entries);
  const rawLinks = els.filter(e => e?.type === ELEMENT_TYPES.LINK).map(e => `${parseTag(e.userData).kind}:${e.numInPage}:[${(e.link?.controlTrailNums ?? []).join(',')}]`);
  console.log(`${LOG} [B-005] tapCache fill page=${page} els=${els.length} rawLinks=${rawLinks.join(' ')} cached=${entries.length} ${describePage(page)}`);
}

