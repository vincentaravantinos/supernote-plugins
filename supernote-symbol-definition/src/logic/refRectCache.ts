import {LOG, ELEMENT_TYPES} from '../constants';
import {parseTag} from '../utils/tags';
import {serializeStroke, strokesBoundingBoxEMR, emrBboxToScreenRect, getPageSizeOrDefault} from '../utils/elementSerializer';
import {readTable} from './symbolTable';
import {getElements} from './resolve';

// ---- types ------------------------------------------------------------------

export interface RefCacheEntry {
  symbolId: string;
  refId: string;
  defPage: number;
  filePath: string;
  // Screen-space bounding rect (integer px) for touch hit-testing
  screenLeft: number;
  screenTop: number;
  screenRight: number;
  screenBottom: number;
}

// CR-019: a reference whose term had no table entry when this page was cached
// (staleness accepted, see DECISIONS.md). Per link, not per refId: pasted
// copies of an orphan share it and healTable never splits them.
export interface OrphanCacheEntry {
  symbolId: string;
  refId: string;
  reflinkNumInPage: number;
  screenLeft: number;
  screenTop: number;
  screenRight: number;
  screenBottom: number;
}

// REQ-109/110: a term's own ink.
export interface DefCacheEntry {
  symbolId: string;
  screenLeft: number;
  screenTop: number;
  screenRight: number;
  screenBottom: number;
}

// ---- module-level cache -----------------------------------------------------

const _cache: Map<number, RefCacheEntry[]> = new Map();
const _orphanCache: Map<number, OrphanCacheEntry[]> = new Map();
const _defCache: Map<number, DefCacheEntry[]> = new Map();
const _loaded: Set<number> = new Set();

function cacheRefRect(page: number, entry: RefCacheEntry): void {
  const entries = _cache.get(page) ?? [];
  // Replace existing entry with same refId, or append.
  const idx = entries.findIndex(e => e.refId === entry.refId);
  if (idx >= 0) entries[idx] = entry;
  else entries.push(entry);
  _cache.set(page, entries);
}

function cacheOrphanRect(page: number, entry: OrphanCacheEntry): void {
  const entries = _orphanCache.get(page) ?? [];
  entries.push(entry);
  _orphanCache.set(page, entries);
}

function cacheDefRect(page: number, entry: DefCacheEntry): void {
  const entries = _defCache.get(page) ?? [];
  entries.push(entry);
  _defCache.set(page, entries);
}

export function hitTest(page: number, x: number, y: number): RefCacheEntry | null {
  const entries = _cache.get(page);
  if (!entries) return null;
  for (const e of entries) {
    if (x >= e.screenLeft && x <= e.screenRight && y >= e.screenTop && y <= e.screenBottom) {
      return e;
    }
  }
  return null;
}

// CR-019: checked by onMotionUp only after hitTest itself misses.
export function hitTestOrphan(page: number, x: number, y: number): OrphanCacheEntry | null {
  const entries = _orphanCache.get(page);
  if (!entries) return null;
  for (const e of entries) {
    if (x >= e.screenLeft && x <= e.screenRight && y >= e.screenTop && y <= e.screenBottom) {
      return e;
    }
  }
  return null;
}

// CR-025: checked by onMotionUp only after hitTest and hitTestOrphan both miss.
export function hitTestDef(page: number, x: number, y: number): DefCacheEntry | null {
  const entries = _defCache.get(page);
  if (!entries) return null;
  for (const e of entries) {
    if (x >= e.screenLeft && x <= e.screenRight && y >= e.screenTop && y <= e.screenBottom) {
      return e;
    }
  }
  return null;
}

export function invalidatePage(page: number): void {
  _cache.delete(page);
  _orphanCache.delete(page);
  _defCache.delete(page);
  _loaded.delete(page);
}

// B-054: for operations that just scanned the whole note — also picks up ink
// moved by hand, which nothing else invalidates.
export function invalidateAllLoadedPages(): void {
  for (const page of Array.from(_loaded)) invalidatePage(page);
}

// ---- lazy rebuild -----------------------------------------------------------

// Fills the page's cache from its tags. Called on finger-up; does nothing
// until the page is invalidated again.
export async function ensurePageLoaded(filePath: string, page: number): Promise<void> {
  if (_loaded.has(page)) return;
  _loaded.add(page);

  const res: any = await getElements(filePath, page);
  if (!res?.success) {
    // B-080: unmark, or the page stays "loaded" with no tap areas and every
    // tap on it misses until the user leaves the page.
    _loaded.delete(page);
    console.warn(`${LOG} refRectCache: read failed page=${page} — will retry on next tap`, res);
    return;
  }
  const elements: any[] = res.result ?? [];

  // Strokes per refId, and per numInPage to resolve one link's own strokes
  // (CR-019: pasted copies of an orphan share a refId).
  const byRef: Map<string, {symbolId: string; strokes: any[]; hasInk: boolean}> = new Map();
  const strokesByNumInPage: Map<number, any> = new Map();
  let hasDefInk = false; // CR-025: a page can hold a symbol's own ink with no local references to it
  for (const el of elements) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const tag = parseTag(el?.userData);
    if (tag.kind === 'def' || tag.kind === 'defm') hasDefInk = true;
    if (tag.kind === 'ref') strokesByNumInPage.set(el.numInPage, el);
    // B-094: the tap area is what the link covers — the reference's ink
    // and its padding dot (CR-041), same strokes as refLinks.strokesOf.
    if (tag.kind !== 'ref' && tag.kind !== 'refpad') continue;
    const {id: symbolId, refId} = tag;
    const bucket = byRef.get(refId) ?? {symbolId, strokes: [], hasInk: false};
    bucket.strokes.push(el);
    if (tag.kind === 'ref') bucket.hasInk = true;
    byRef.set(refId, bucket);
  }

  if (byRef.size === 0 && !hasDefInk) return;

  // B-101: no record yet (note renamed/copied) is not "no terms" — every
  // reference would look orphaned and get a ⚠. Build nothing and stay
  // unloaded until a plugin button recovers the record (REQ-100).
  const table = await readTable(filePath);
  if (!table) {
    _loaded.delete(page);
    console.log(`${LOG} refRectCache: no record for this note yet, page=${page} left unloaded (B-101)`);
    return;
  }
  const defPageOf: Map<string, number> = new Map(
    table.symbols.map(s => [s.id, s.defPage]),
  );

  const pageSize = await getPageSizeOrDefault(filePath, page);

  for (const [refId, {symbolId, strokes, hasInk}] of byRef) {
    if (!hasInk) continue; // a stray padding dot alone isn't a reference
    const defPage = defPageOf.get(symbolId);
    if (defPage === undefined) continue;

    const serialized = await Promise.all(strokes.map(el => serializeStroke(el)));
    const valid = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
    const emrBbox = strokesBoundingBoxEMR(valid, pageSize);
    if (!emrBbox) {
      console.warn(`${LOG} refRectCache: empty bbox for ref=${refId}, skipping`);
      continue;
    }

    const screenRect = emrBboxToScreenRect(emrBbox, pageSize, 300);
    cacheRefRect(page, {
      symbolId, refId, defPage, filePath,
      screenLeft: screenRect.left, screenTop: screenRect.top,
      screenRight: screenRect.right, screenBottom: screenRect.bottom,
    });
  }

  // Orphans: links whose term has no table entry (see OrphanCacheEntry).
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind !== 'reflink') continue;
    if (defPageOf.get(tag.id) !== undefined) continue; // not orphaned

    const controlNums: number[] = el?.link?.controlTrailNums ?? [];
    const strokes = controlNums.map(n => strokesByNumInPage.get(n)).filter((s): s is any => s !== undefined);
    if (strokes.length === 0) continue;

    const serialized = await Promise.all(strokes.map(s => serializeStroke(s)));
    const valid = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
    const emrBbox = strokesBoundingBoxEMR(valid, pageSize);
    if (!emrBbox) continue;

    const screenRect = emrBboxToScreenRect(emrBbox, pageSize, 300);
    cacheOrphanRect(page, {
      symbolId: tag.id, refId: tag.refId, reflinkNumInPage: el.numInPage,
      screenLeft: screenRect.left, screenTop: screenRect.top,
      screenRight: screenRect.right, screenBottom: screenRect.bottom,
    });
  }

  // REQ-109/110: terms' own ink.
  const byDefSymbol: Map<string, any[]> = new Map();
  for (const el of elements) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const tag = parseTag(el?.userData);
    if (tag.kind !== 'def' && tag.kind !== 'defm') continue;
    const strokes = byDefSymbol.get(tag.id) ?? [];
    strokes.push(el);
    byDefSymbol.set(tag.id, strokes);
  }
  for (const [symbolId, strokes] of byDefSymbol) {
    const serialized = await Promise.all(strokes.map(el => serializeStroke(el)));
    const valid = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
    const emrBbox = strokesBoundingBoxEMR(valid, pageSize);
    if (!emrBbox) continue;

    const screenRect = emrBboxToScreenRect(emrBbox, pageSize, 300);
    cacheDefRect(page, {
      symbolId,
      screenLeft: screenRect.left, screenTop: screenRect.top,
      screenRight: screenRect.right, screenBottom: screenRect.bottom,
    });
  }

  console.log(`${LOG} refRectCache: loaded page=${page} entries=${_cache.get(page)?.length ?? 0} orphanEntries=${_orphanCache.get(page)?.length ?? 0} defEntries=${_defCache.get(page)?.length ?? 0}`);
}
