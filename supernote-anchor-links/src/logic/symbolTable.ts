import {PluginFileAPI} from 'sn-plugin-lib';
import {LOG, SCHEMA_V, TAG_DEF, TAG_DEFMARK, TAG_REF} from '../constants';
import {SymbolTable, SymbolRecord, RefLocation, OrphanGroup} from '../model/types';
import {parseTag, buildRefTag, buildRefPadTag, makeRefId} from '../utils/tags';
import {readStorageJson, writeStorageJson} from '../utils/fileStorage';
import {linkReferences, RefLinkTarget} from './refLinks';
import {updateBusyText} from './pickerBridge';
import {getElements} from './resolve';
import {relinkPreviews} from './previewPaths';

// ---- low-level read/write ---------------------------------------------------

// Storage file: JSON map of note path → SymbolTable, one file for every note
// on the tablet. Returns null if it is absent or has no entry for this note.
export async function readTable(filePath: string): Promise<SymbolTable | null> {
  const raw = await readStorageJson();
  if (!raw) return null;
  try {
    const map = JSON.parse(raw) as Record<string, SymbolTable>;
    return map[filePath] ?? null;
  } catch {
    return null;
  }
}

// Read-modify-write of the whole map (not atomic).
export async function writeTable(filePath: string, table: SymbolTable): Promise<void> {
  const raw = await readStorageJson();
  let map: Record<string, SymbolTable> = {};
  if (raw) {
    try { map = JSON.parse(raw); } catch {}
  }
  map[filePath] = table;
  await writeStorageJson(JSON.stringify(map));
  console.log(`${LOG} writeTable: wrote table for ${filePath} (${table.symbols.length} symbol(s))`);
}

// ---- higher-level helpers ---------------------------------------------------

export async function getOrCreateTable(filePath: string): Promise<SymbolTable> {
  return (await readTable(filePath)) ?? {v: SCHEMA_V, symbols: []};
}

export async function upsertSymbol(filePath: string, record: SymbolRecord): Promise<void> {
  const table = await getOrCreateTable(filePath);
  const idx = table.symbols.findIndex(s => s.id === record.id);
  if (idx >= 0) table.symbols[idx] = record;
  else table.symbols.push(record);
  await writeTable(filePath, table);
}

export async function addRef(
  filePath: string,
  symbolId: string,
  ref: RefLocation,
): Promise<void> {
  const table = await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) {
    console.error(`${LOG} addRef: symbol ${symbolId} not found in table`);
    return;
  }
  sym.refs.push(ref);
  await writeTable(filePath, table);
}

// ---- self-heal --------------------------------------------------------------

// 10 s is deliberately long: getElements can take seconds on a full page
// (SDK_DOC.md §1), and a timeout must not pass for an empty page. A
// nonexistent page answers in ~13 ms anyway (B-015).
function getElementsTimeout(filePath: string, page: number): Promise<any> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    getElements(filePath, page),
    new Promise<{success: false}>(resolve => { timer = setTimeout(() => resolve({success: false}), 10000); }),
  ]).finally(() => clearTimeout(timer)); // don't leave a 10 s timer per read
}

// B-038: one failed read must not pass for "end of note" or "content
// deleted" — that lost data. Failures answer in ~13 ms, so retries are cheap.
const FETCH_RETRIES = 2;
async function getElementsWithRetry(filePath: string, page: number): Promise<any> {
  let res: any;
  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt++) {
    res = await getElementsTimeout(filePath, page);
    if (res?.success) return res;
  }
  return res;
}

interface ScanResult {
  symbolMap: Map<string, SymbolRecord>;
  pendingRefs: Map<string, RefLocation[]>; // refs whose def was never found
  // One entry per link tagged "symbolId:refId". More than one = copy-pasted
  // references sharing an identity (CR-006); each link's controlTrailNums
  // says which strokes are its own.
  reflinksByTag: Map<string, Array<{page: number; numInPage: number}>>;
  // Definition strokes note-wide, by term (B-061): recoverOrphanAction
  // untags leftovers on any page, not just its own.
  defContentPagesById: Map<string, Array<{page: number; numInPage: number}>>;
  // Pages holding a term's 'def' anchor stroke — one per physical copy, so
  // more than one = the term was copy-pasted (B-048).
  defTagPagesById: Map<string, number[]>;
  // B-038: some pages couldn't be read. A term or reference missing from the
  // maps is then NOT proof of deletion — treating it so wipes real content.
  stoppedDueToFailure: boolean;
}

// Reads every page's tags. `label` (CR-064, REQ-104) words the busy text for
// a caller whose scan has a specific purpose.
export async function scanTags(
  filePath: string,
  label: (page: number, total: number) => string = (page, total) => `Scanning page ${page} of ${total}…`,
): Promise<ScanResult> {
  const symbolMap = new Map<string, SymbolRecord>();
  const pendingRefs = new Map<string, RefLocation[]>(); // refs seen before their def
  const reflinksByTag = new Map<string, Array<{page: number; numInPage: number}>>();
  const defContentPagesById = new Map<string, Array<{page: number; numInPage: number}>>();
  const defTagPagesById = new Map<string, number[]>();

  // Shared by both page loops below. Returns whether the page has any tag.
  function processPage(page: number, elements: any[]): boolean {
    let foundTag = false;
    for (const el of elements) {
      const tag = parseTag(el?.userData);
      if (tag.kind === 'def') {
        foundTag = true;
        // B-048: every sighting counts, known id or not.
        const pages = defTagPagesById.get(tag.id) ?? [];
        pages.push(page);
        defTagPagesById.set(tag.id, pages);
        // A 'defmark' seen earlier may have created the entry — keep its refs.
        const existing = symbolMap.get(tag.id);
        if (existing) {
          existing.defPage = page;
        } else {
          const buffered = pendingRefs.get(tag.id) ?? [];
          pendingRefs.delete(tag.id);
          symbolMap.set(tag.id, {id: tag.id, defPage: page, refs: buffered});
        }
      } else if (tag.kind === 'defmark') {
        // B-023: the ≝ alone counts as the term being there (its ink may be
        // erased mid-redefine).
        foundTag = true;
        if (!symbolMap.has(tag.id)) {
          const buffered = pendingRefs.get(tag.id) ?? [];
          pendingRefs.delete(tag.id);
          symbolMap.set(tag.id, {id: tag.id, defPage: page, refs: buffered});
        }
      } else if (tag.kind === 'ref') {
        foundTag = true;
        const sym = symbolMap.get(tag.id);
        if (sym) {
          if (!sym.refs.some(r => r.refId === tag.refId)) sym.refs.push({page, refId: tag.refId});
        } else {
          const pending = pendingRefs.get(tag.id) ?? [];
          if (!pending.some(r => r.refId === tag.refId)) pending.push({page, refId: tag.refId});
          pendingRefs.set(tag.id, pending);
        }
      } else if (tag.kind === 'reflink') {
        foundTag = true;
        const key = `${tag.id}:${tag.refId}`;
        const entries = reflinksByTag.get(key) ?? [];
        entries.push({page, numInPage: el.numInPage});
        reflinksByTag.set(key, entries);
      } else if (tag.kind === 'defcontent') {
        foundTag = true;
        const entries = defContentPagesById.get(tag.id) ?? [];
        entries.push({page, numInPage: el.numInPage});
        defContentPagesById.set(tag.id, entries);
      } else if (tag.kind === 'defm') {
        foundTag = true;
      }
    }
    return foundTag;
  }

  // B-041: with the real page count, any failed read below is a real
  // failure, never the end of the note.
  const totalRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const knownTotal: number | null = typeof totalRes?.result === 'number' ? totalRes.result : null;

  let stoppedDueToFailure = false;

  if (knownTotal !== null) {
    for (let page = 0; page < knownTotal; page++) {
      // CR-017: no-op unless the busy indicator is actually showing.
      updateBusyText(label(page + 1, knownTotal));
      const res: any = await getElementsWithRetry(filePath, page);
      if (!res?.success) {
        stoppedDueToFailure = true;
        continue;
      }
      processPage(page, res.result ?? []);
    }
  } else {
    // Page count unavailable (rare): stop after a run of tagless pages. Can
    // mistake a run of failed reads for the end of the note.
    const MAX_PAGES = 100;
    const STREAK_LIMIT = 3;
    let emptyStreak = 0;
    let streakHasFailure = false;

    for (let page = 0; page < MAX_PAGES; page++) {
      const res: any = await getElementsWithRetry(filePath, page);
      if (!res?.success) {
        streakHasFailure = true;
        if (++emptyStreak >= STREAK_LIMIT) { stoppedDueToFailure = streakHasFailure; break; }
        continue;
      }
      const foundTag = processPage(page, res.result ?? []);
      if (foundTag) streakHasFailure = false;
      emptyStreak = foundTag ? 0 : emptyStreak + 1;
      if (emptyStreak >= STREAK_LIMIT) { stoppedDueToFailure = streakHasFailure; break; }
    }
  }

  return {symbolMap, pendingRefs, reflinksByTag, defContentPagesById, defTagPagesById, stoppedDueToFailure};
}

// B-048: terms present in several copies, and the pages those are on
// (named in the refusal message).
function computeDuplicateDefs(scan: ScanResult): Map<string, number[]> {
  const result = new Map<string, number[]>();
  for (const [id, pages] of scan.defTagPagesById) {
    if (pages.length > 1) result.set(id, pages);
  }
  return result;
}

async function buildTableFromScan(filePath: string): Promise<{table: SymbolTable; duplicateDefs: Map<string, number[]>}> {
  const scan = await scanTags(filePath);
  const symbols = Array.from(scan.symbolMap.values());
  console.log(`${LOG} buildTableFromScan: found ${symbols.length} symbol(s)`);
  return {table: {v: SCHEMA_V, symbols}, duplicateDefs: computeDuplicateDefs(scan)};
}

// References whose term exists nowhere in the note. Reads the tags, not the
// table: healing drops a gone term's references from it.
export async function findOrphanedReferences(
  filePath: string,
): Promise<{
  groups: OrphanGroup[];
  inconclusive: boolean;
  defContentPagesById: Map<string, Array<{page: number; numInPage: number}>>;
}> {
  const {pendingRefs, reflinksByTag, defContentPagesById, stoppedDueToFailure} = await scanTags(filePath);
  const groups = Array.from(pendingRefs.entries())
    .map(([symbolId, refs]) => {
      // B-042: pendingRefs holds one entry per refId, but pasted copies share
      // it — expand to one entry per link, so each copy is listed.
      const expandedRefs = refs.flatMap(ref => {
        const instances = reflinksByTag.get(`${symbolId}:${ref.refId}`);
        return instances && instances.length > 0
          // reflinkNumInPage lets callers resolve this one copy's strokes.
          ? instances.map(inst => ({page: inst.page, refId: ref.refId, reflinkNumInPage: inst.numInPage}))
          : [ref];
      });
      return {symbolId, refs: expandedRefs};
    })
    .sort((a, b) => Math.min(...a.refs.map(r => r.page)) - Math.min(...b.refs.map(r => r.page)));
  console.log(`${LOG} findOrphanedReferences: found ${groups.length} orphaned group(s), inconclusive=${stoppedDueToFailure}`);
  return {groups, inconclusive: stoppedDueToFailure, defContentPagesById};
}

// REQ-142: terms the table considers live. Ink tagged for any other id counts
// as plain ink.
export function liveSymbolIds(table: SymbolTable): Set<string> {
  return new Set(table.symbols.map(s => s.id));
}

export function recoveredMessage(recovered: number, noPreview: number): string {
  const terms = recovered === 1 ? '1 term' : `${recovered} terms`;
  let msg = `This note had no term record yet: ${terms} found in it and recovered.`;
  if (noPreview > 0) {
    const who = noPreview === recovered ? (recovered === 1 ? 'It has' : 'They have') : `${noPreview} of them have`;
    msg += ` ${who} no preview yet: press Terms, then Repair terms to restore ${noPreview === 1 ? 'it' : 'them'}.`;
  }
  return msg;
}

// Call at the start of every user-triggered operation; returns the table so
// callers don't read it again (CR-007).
// - No table for this note → rebuild it from a full scan.
// - Otherwise heal it, every time: once per session missed deletions
//   (B-016). Costs one read per page holding a term or reference; the full
//   scan runs only if something moved, or with forceFullScan.
export async function ensureHealthy(
  filePath: string,
  opts?: {forceFullScan?: boolean},
): Promise<{table: SymbolTable; duplicateDefs: Map<string, number[]>; changed: boolean}> {
  const existing = await readTable(filePath);
  if (existing === null) {
    const {table: rebuilt, duplicateDefs} = await buildTableFromScan(filePath); // already a full scan; opts moot here
    if (rebuilt.symbols.length > 0) {
      // CR-065 (REQ-100): tags hold no preview path; point terms back at
      // images still on the tablet. Capturing missing ones visits pages —
      // left to Repair terms, which the message names.
      const noPreview = await relinkPreviews(rebuilt);
      await writeTable(filePath, rebuilt);
      alert(recoveredMessage(rebuilt.symbols.length, noPreview ?? 0));
    }
    return {table: rebuilt, duplicateDefs, changed: rebuilt.symbols.length > 0};
  }
  const {table: healed, duplicateDefs, changed} = await healTable(filePath, existing, opts);
  if (healed.symbols.length === 0) {
    // B-038: healing may wrongly conclude every term is gone; one extra scan
    // is cheaper than orphaning real content.
    const {table: rebuilt, duplicateDefs: rebuiltDuplicateDefs} = await buildTableFromScan(filePath);
    if (rebuilt.symbols.length > 0) {
      await relinkPreviews(rebuilt); // CR-065/B-089
      await writeTable(filePath, rebuilt);
      console.warn(`${LOG} ensureHealthy: healTable found 0 symbols but a fresh rescan recovered ${rebuilt.symbols.length} — see B-038`);
      return {table: rebuilt, duplicateDefs: rebuiltDuplicateDefs, changed: true};
    }
  }
  return {table: healed, duplicateDefs, changed};
}

// Re-tag one reference copy's strokes (those its link's controlTrailNums
// lists) to a new refId, in place on `elements`. B-072: a padding dot
// (TD_REFPAD) stays TD_REFPAD, or the distinction that keeps it out of a
// future recovery's captured ink erodes on the next copy-paste. Strokes
// only — SDK_DOC: a link and its own strokes can't share one
// modifyElements call; the caller handles the link.
export async function retagRefStrokes(
  filePath: string,
  page: number,
  elements: any[],
  controlNums: number[],
  symbolId: string,
  newRefId: string,
): Promise<boolean> {
  const strokeEls = elements.filter(el => controlNums.includes(el.numInPage));
  for (const el of strokeEls) {
    const wasPad = parseTag(el?.userData).kind === 'refpad';
    el.userData = wasPad ? buildRefPadTag(symbolId, newRefId) : buildRefTag(symbolId, newRefId);
  }
  const res: any = await PluginFileAPI.modifyElements(filePath, page, strokeEls);
  if (!res?.success) {
    console.error(`${LOG} retagRefStrokes: modifyElements failed for ${symbolId} on page=${page}`, res);
    return false;
  }
  return true;
}

// Gives one pasted copy of a reference (CR-006) its own refId: strokes first,
// then its link. Returns the new location; healTable writes the table.
//
// Works on the caller's already-read `elements` (CR-009): its numInPage stay
// valid across the copies on a page — strokes are only retagged, and the link
// writer reads the page itself.
async function disambiguateDuplicateRef(
  filePath: string,
  symbolId: string,
  page: number,
  linkNumInPage: number,
  elements: any[],
  defPage: number,
): Promise<RefLocation | null> {
  const linkEl = elements.find(el => el.numInPage === linkNumInPage);
  const controlNums: number[] | undefined = linkEl?.link?.controlTrailNums;
  if (!linkEl || !controlNums) return null;

  const newRefId = makeRefId();
  if (!(await retagRefStrokes(filePath, page, elements, controlNums, symbolId, newRefId))) return null;

  // B-060: rebuild the link, don't relabel it — a pasted link's geometry
  // isn't reliable.
  const failed = await linkReferences(filePath, page, [{symbolId, refId: newRefId, destPage: defPage}]);
  if (failed.length > 0) return null;

  console.warn(`${LOG} disambiguateDuplicateRef: split duplicate ref for ${symbolId} on page=${page} → new refId=${newRefId}`);
  return {page, refId: newRefId};
}

// REQ-101/135: point every listed reference's link at the term's current
// page. Used by healTable (a scan found the term moved) and
// resolveMovedDefinition (a tap did). Returns the pages changed, so callers
// can drop cached reads of them.
// CR-064: one linkReferences call per page, not per reference — each call
// costs several saves and reads.
export async function repairRefLinks(
  filePath: string,
  symbolId: string,
  refs: RefLocation[],
  defPage: number,
  getPageEls: (page: number) => Promise<any[]>,
): Promise<Set<number>> {
  const byPage = new Map<number, string[]>();
  for (const ref of refs) {
    const ids = byPage.get(ref.page) ?? [];
    if (!ids.includes(ref.refId)) ids.push(ref.refId);
    byPage.set(ref.page, ids);
  }
  const repairedPages = new Set<number>();
  let pageIdx = 0;
  for (const [page, refIds] of byPage) {
    pageIdx++;
    updateBusyText(`Term was moved to page ${defPage + 1}. Updating its references (page ${pageIdx} of ${byPage.size} with references)…`);
    const els = await getPageEls(page);
    // A reference with no link at all is left to Repair terms.
    const targets: RefLinkTarget[] = refIds
      .filter(refId => els.some(el => {
        const t = parseTag(el?.userData);
        return t.kind === 'reflink' && t.id === symbolId && t.refId === refId;
      }))
      .map(refId => ({symbolId, refId, destPage: defPage}));
    if (targets.length === 0) continue;
    const failed = await linkReferences(filePath, page, targets);
    if (failed.length < targets.length) {
      repairedPages.add(page);
      console.warn(`${LOG} repairRefLinks: ${symbolId} page=${page} repaired ${targets.length - failed.length}/${targets.length} → defPage=${defPage}`);
    }
  }
  return repairedPages;
}

// REQ-130/131/135: a tapped reference's term isn't where expected — look for
// it in the whole note and repair all its references (CR-063), for this term
// only. The tapped reference is included even if the scan missed it.
export async function resolveMovedDefinition(
  filePath: string,
  symbolId: string,
  refId: string,
  refPage: number,
  refPageEls: any[],
): Promise<{status: 'moved'; newDefPage: number; repairedPages: Set<number>} | {status: 'gone'} | {status: 'inconclusive'}> {
  const scan = await scanTags(filePath, (page, total) => `Term not where expected. Looking for it (page ${page} of ${total})…`);
  if (scan.stoppedDueToFailure) return {status: 'inconclusive'};

  const sym = scan.symbolMap.get(symbolId);
  if (!sym) return {status: 'gone'};

  const newDefPage = sym.defPage;
  const refs: RefLocation[] = sym.refs.some(r => r.refId === refId && r.page === refPage)
    ? sym.refs
    : [{page: refPage, refId}, ...sym.refs];
  const getPageEls = async (page: number): Promise<any[]> => {
    if (page === refPage) return refPageEls;
    const res: any = await getElementsWithRetry(filePath, page);
    return res?.success ? (res.result ?? []) : [];
  };
  const repairedPages = await repairRefLinks(filePath, symbolId, refs, newDefPage, getPageEls);

  // Only this term's page is updated; healTable does the rest later.
  const table = await getOrCreateTable(filePath);
  const record = table.symbols.find(s => s.id === symbolId);
  if (record) {
    record.defPage = newDefPage;
    await writeTable(filePath, table);
  }

  return {status: 'moved', newDefPage, repairedPages};
}

// Checks every term in the table against the note. Rewrites the table only if
// something changed; returns the healed one.
// - Stored pages are hints (page insert/delete, cut-paste, drag). A term or
//   reference not on its page is looked for in one full scan per call
//   (B-013); found nowhere → removed (Find orphans reports the references).
// - Pasted copies of a reference get their own refId (CR-006). Same-page
//   copies are always caught, cross-page ones only if the full scan ran.
// `preloaded`: the caller's already-read table (CR-007).
export async function healTable(
  filePath: string,
  preloaded?: SymbolTable,
  opts?: {forceFullScan?: boolean},
): Promise<{table: SymbolTable; duplicateDefs: Map<string, number[]>; changed: boolean}> {
  const table = preloaded ?? await getOrCreateTable(filePath);
  let changed = false;
  const survivingSymbols: SymbolRecord[] = [];

  let scan: ScanResult | null = null;
  const getScan = async (): Promise<ScanResult> => scan ?? (scan = await scanTags(filePath));
  // B-046/B-047: redefine and Find usages need every reference, including
  // copies pasted to another page that still share a refId — only the full
  // scan finds those. Other callers stay on the cheap path.
  if (opts?.forceFullScan) await getScan();

  // One read per page per call (CR-007); dropped once the page's tags change.
  const pageCache = new Map<number, any[]>();
  // Pages that couldn't be read (B-038): their empty result must not count as
  // "not found". Not cached, so a later lookup tries again.
  const failedPages = new Set<number>();
  const getPageElements = async (page: number): Promise<any[]> => {
    const cached = pageCache.get(page);
    if (cached) return cached;
    const res: any = await getElementsWithRetry(filePath, page);
    if (!res?.success) {
      failedPages.add(page);
      return [];
    }
    failedPages.delete(page);
    const els: any[] = res.result ?? [];
    pageCache.set(page, els);
    return els;
  };

  // B-051: a page past the note's end fails forever (pages deleted
  // elsewhere), unlike a flaky read — only the page count tells them apart.
  // Unknown count → Infinity: treated as flaky, the record is kept.
  let totalPages: number | null = null;
  const getTotalPages = async (): Promise<number> => {
    if (totalPages !== null) return totalPages;
    const res: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
    const result: number = typeof res?.result === 'number' ? res.result : Infinity;
    totalPages = result;
    return result;
  };

  for (const sym of table.symbols) {
    let defPage = sym.defPage;
    // B-023: the ≝ alone counts as the term being there — during an
    // erase-first redefine it's all that's left.
    const defPageEls = await getPageElements(defPage);
    let defFound = defPageEls.some(el =>
      typeof el?.userData === 'string' &&
      (el.userData.startsWith(`${TAG_DEF}${sym.id}`) || el.userData.startsWith(`${TAG_DEFMARK}${sym.id}`)));
    let rescanned: SymbolRecord | undefined;

    // B-038: unreadable page → inconclusive, keep the record.
    if (!defFound && failedPages.has(defPage)) {
      const total = await getTotalPages();
      if (defPage < total) {
        console.warn(`${LOG} healTable: symbol ${sym.id} defPage ${defPage} fetch failed — inconclusive, keeping as-is`);
        survivingSymbols.push(sym);
        continue;
      }
      // B-051: that page no longer exists → fall through to the scan.
      console.warn(`${LOG} healTable: symbol ${sym.id} defPage ${defPage} is beyond the note's ${total} page(s) — falling through to re-anchor scan`);
    }

    if (!defFound) {
      const scanResult = await getScan();
      rescanned = scanResult.symbolMap.get(sym.id);
      if (rescanned) {
        defPage = rescanned.defPage;
        defFound = true;
        changed = true;
        console.warn(`${LOG} healTable: symbol ${sym.id} definition moved ${sym.defPage} → ${defPage}`);
      } else if (scanResult.stoppedDueToFailure) {
        // B-038: the scan missed pages too — inconclusive.
        console.warn(`${LOG} healTable: symbol ${sym.id} definition not found but scan was inconclusive — keeping as-is`);
        survivingSymbols.push(sym);
        continue;
      }
    }

    if (!defFound) {
      console.warn(`${LOG} healTable: symbol ${sym.id} definition missing — removing from table`);
      changed = true;
      continue;
    }

    // The references' links still point at the old page — rebuilt below.
    const defMoved = defPage !== sym.defPage;

    const validRefs: RefLocation[] = [];
    const newRefsToAdd: RefLocation[] = [];
    for (const ref of sym.refs) {
      let refPage = ref.page;
      let pageEls: any[] = await getPageElements(refPage);
      const refPrefix = `${TAG_REF}${sym.id}:${ref.refId}`;
      let refFound = pageEls.some(el => typeof el?.userData === 'string' && el.userData.startsWith(refPrefix));

      // B-038: as for the term above. No duplicate check on unread data.
      if (!refFound && failedPages.has(refPage)) {
        const total = await getTotalPages();
        if (refPage < total) {
          console.warn(`${LOG} healTable: symbol ${sym.id} ref ${ref.refId} page ${refPage} fetch failed — inconclusive, keeping as-is`);
          validRefs.push({page: refPage, refId: ref.refId});
          continue;
        }
        // B-051: same reasoning as the def branch above.
        console.warn(`${LOG} healTable: symbol ${sym.id} ref ${ref.refId} page ${refPage} is beyond the note's ${total} page(s) — falling through to re-anchor scan`);
      }

      if (!refFound) {
        const scanResult = await getScan();
        const symScan = rescanned ?? scanResult.symbolMap.get(sym.id);
        const movedRef = symScan?.refs.find(r => r.refId === ref.refId);
        if (movedRef) {
          refPage = movedRef.page;
          refFound = true;
          changed = true;
          console.warn(`${LOG} healTable: symbol ${sym.id} ref ${ref.refId} moved ${ref.page} → ${refPage}`);
          pageEls = await getPageElements(refPage);
        } else if (scanResult.stoppedDueToFailure) {
          console.warn(`${LOG} healTable: symbol ${sym.id} ref ${ref.refId} not found but scan was inconclusive — keeping as-is`);
          validRefs.push({page: refPage, refId: ref.refId});
          continue;
        }
      }

      if (!refFound) {
        changed = true;
        continue;
      }
      validRefs.push({page: refPage, refId: ref.refId});

      // Copies sharing this refId: note-wide if the scan ran, else on this
      // page only (no extra read).
      const dupKey = `${sym.id}:${ref.refId}`;
      const dupEntries: Array<{page: number; numInPage: number}> = scan
        ? (scan.reflinksByTag.get(dupKey) ?? [])
        : pageEls
            .filter(el => { const t = parseTag(el?.userData); return t.kind === 'reflink' && t.id === sym.id && t.refId === ref.refId; })
            .map(el => ({page: refPage, numInPage: el.numInPage}));

      // Keep the copy on refPage (already in validRefs; not necessarily the
      // first entry) and split off the others.
      let kept = false;
      const toDisambiguate = dupEntries.filter(e => {
        if (!kept && e.page === refPage) { kept = true; return false; }
        return true;
      });
      // CR-009: copies on one page share one cached read, retagged in place.
      const touchedPages = new Set<number>();
      for (const extra of toDisambiguate) {
        const dupPageEls = await getPageElements(extra.page);
        touchedPages.add(extra.page);
        const newRef = await disambiguateDuplicateRef(filePath, sym.id, extra.page, extra.numInPage, dupPageEls, defPage);
        if (newRef) {
          newRefsToAdd.push(newRef);
          changed = true;
        }
      }
      // Tags changed (or a change failed halfway) — read these pages again.
      for (const p of touchedPages) pageCache.delete(p);
    }

    // CR-015: now that the reference list is final, split-off copies included.
    if (defMoved) {
      const repairedPages = await repairRefLinks(filePath, sym.id, [...validRefs, ...newRefsToAdd], defPage, getPageElements);
      for (const p of repairedPages) pageCache.delete(p);
    }

    survivingSymbols.push({...sym, defPage, refs: [...validRefs, ...newRefsToAdd]});
  }

  // B-048: only known if the full scan ran; empty otherwise.
  const duplicateDefs = scan ? computeDuplicateDefs(scan) : new Map<string, number[]>();

  if (changed) {
    const healed: SymbolTable = {v: SCHEMA_V, symbols: survivingSymbols};
    await writeTable(filePath, healed);
    return {table: healed, duplicateDefs, changed};
  }
  return {table, duplicateDefs, changed};
}
