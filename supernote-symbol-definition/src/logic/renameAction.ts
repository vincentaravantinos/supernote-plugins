import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PointUtils} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG, ELEMENT_TYPES} from '../constants';
import {SerializedStroke, SymbolTable, RefLocation} from '../model/types';
import {buildDefTag, buildDefmTag, buildRefTag, buildRefPadTag} from '../utils/tags';
import {parseTag} from '../utils/tags';
import {
  serializeStroke, buildStroke, strokesBoundingBoxEMR, buildDefMarkEl, buildDefLineEl,
  buildRefPaddingDotEl, emrBboxToScreenRect, getPageSizeOrDefault, defMarkFitsRight, deletePreviewPng,
} from '../utils/elementSerializer';
import {RIGHT_EDGE_REFUSAL, INK_NOT_COPIED_REFUSAL, INK_KEPT_FAILURE} from './refusals';
import {insertCopies} from './insertCopies';
import {getOrCreateTable, upsertSymbol} from './symbolTable';
import {resolveSymbolElementsOnPage, getElements} from './resolve';
import {linkReferences} from './refLinks';
import {shiftIntoPage} from '../utils/placement';
import {invalidatePage} from './refRectCache';
import {updateBusyText} from './pickerBridge';
import {forgetUsages} from './resultLists';
import {captureTermPreview} from './termPreview';

// Redefine (REQ-040–048): the lassoed strokes become the term's ink.
//   filePath     : current note
//   currentPage  : the shown page — must be the term's own page
//   symbolId     : the term found in the lasso
//   newElements  : the lassoed strokes (old ink kept and/or new ink)
//   preloadedTable : the caller's already-loaded table (CR-007), if any —
//   avoids a redundant re-read of data ensureHealthy just fetched/healed.
//
// B-096: the term's ink stays exactly where the user wrote it — never
// realigned onto the old ink (that moved the term and left the host's
// outline of a rebuilt stroke over the erased original, so the preview
// lasso missed it). The ≝ and underline follow the ink. References are
// redrawn with the new shape, each keeping its own top-left corner.
export async function renameAction(
  filePath: string,
  currentPage: number,
  symbolId: string,
  newElements: any[],
  preloadedTable?: SymbolTable,
): Promise<string | null> {
  const table = preloadedTable ?? await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return 'Term not found — it may have been deleted.';
  const defPage = sym.defPage;
  // B-096: only reachable by pasting a lone ≝ or definition onto another page.
  if (currentPage !== defPage) return `Redefine the term on its own page (page ${defPage + 1}).`;

  const defPageSize = await getPageSizeOrDefault(filePath, defPage);

  // 3. Serialize new strokes before any mutations.
  const serialized = await Promise.all(newElements.map(el => serializeStroke(el)));
  const validNew = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (validNew.length === 0) return 'Failed to read new stroke data.';
  // B-102: every lassoed stroke is deleted below — each needs its copy.
  if (validNew.length < newElements.length) return INK_NOT_COPIED_REFUSAL;

  // REQ-014: no room for the ≝ right of the new ink → refuse before any write.
  const newBboxOnDef  = strokesBoundingBoxEMR(validNew, defPageSize);
  const newScreenRect = newBboxOnDef ? emrBboxToScreenRect(newBboxOnDef, defPageSize, 0) : null;
  if (newScreenRect && !defMarkFitsRight(newScreenRect, defPageSize)) return RIGHT_EDGE_REFUSAL;

  // 4. Resolve old def strokes and old marker from the def page (single getElements call).
  // oldDefTagged can legitimately be empty: the user may have erased the old
  // definition ink by hand before writing the new ink in its place (the
  // erase-first redefine workflow). Only bail if the marker is gone too —
  // that means the symbol has no trace left on the page at all.
  const allOldTagged = await resolveSymbolElementsOnPage(filePath, defPage, symbolId, ['def', 'defm', 'defmark', 'defline']);
  const oldDefTagged  = allOldTagged.filter(t => t.tag.kind === 'def' || t.tag.kind === 'defm');
  const oldMarkTagged = allOldTagged.filter(t => t.tag.kind === 'defmark');
  const oldLineTagged = allOldTagged.filter(t => t.tag.kind === 'defline');
  if (oldDefTagged.length === 0 && oldMarkTagged.length === 0) {
    return `Term not found on page ${defPage + 1} — it may have been deleted.`;
  }

  // 5. The new ink stays where it was written (B-096: no realignment).
  const noMove = {x: 0, y: 0};

  // 7. Dismiss lasso, save.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  // 8. Build new tagged def strokes at natural thickness, positioned at the old def location.
  const newDefEls: any[] = [];
  for (let i = 0; i < validNew.length; i++) {
    const userData = i === 0 ? buildDefTag(symbolId) : buildDefmTag(symbolId);
    const el = await buildStroke(validNew[i], defPage, userData, noMove, defPageSize);
    if (!el) return INK_NOT_COPIED_REFUSAL; // B-102: nothing written yet
    newDefEls.push(el);
  }
  const newDefStrokeCount = newDefEls.length;

  // 8b. Build new ≝ marker and batch it into the same insertElements call.
  const newMarkEl = newScreenRect
    ? await buildDefMarkEl(symbolId, newScreenRect, defPage, defPageSize)
    : null;
  if (newMarkEl) newDefEls.push(newMarkEl);

  // 8c. Build new definition underline (F-011) and batch it in too.
  const newLineEl = newScreenRect
    ? await buildDefLineEl(symbolId, newScreenRect, defPage, defPageSize)
    : null;
  if (newLineEl) newDefEls.push(newLineEl);

  // 9. Insert new def strokes (crash-safe: before delete); nothing is
  // deleted, on this page or any reference's, unless they all landed (B-102).
  const isOwn = (el: any) => { const t = parseTag(el?.userData); return (t.kind === 'def' || t.kind === 'defm') && t.id === symbolId; };
  const [defLanded] = await insertCopies(filePath, defPage, newDefEls, [{matches: isOwn, copies: newDefStrokeCount}]);
  if (!defLanded) return INK_KEPT_FAILURE;

  // 10. Delete old def strokes, old marker, old underline, and the raw new strokes.
  const oldDefNums  = oldDefTagged.map(te => te.numInPage);
  const oldMarkNums = oldMarkTagged.map(t => t.numInPage);
  const oldLineNums = oldLineTagged.map(t => t.numInPage);
  const newRawNums  = newElements.map((el: any) => el.numInPage as number);
  await PluginFileAPI.deleteElements(filePath, defPage, [...oldDefNums, ...oldMarkNums, ...oldLineNums, ...newRawNums]);

  // B-054: the redefined def/marker ink must be visible to hitTestDef
  // immediately. The ref-page loop below (step 11) already invalidates
  // each refPage it touches, but defPage itself needs its own call —
  // it's only covered by that loop when a reference happens to share
  // defPage's page, which isn't guaranteed.
  invalidatePage(defPage);

  // 11. Update all references, grouped by page (CR-007 round 2) — refs
  // sharing a page get their insert/delete/link calls batched into one
  // round trip each instead of one per reference. Groups still run
  // sequentially relative to each other (no parallelism introduced).
  const refsByPage = new Map<number, RefLocation[]>();
  for (const ref of sym.refs) {
    const list = refsByPage.get(ref.page) ?? [];
    list.push(ref);
    refsByPage.set(ref.page, list);
  }
  // CR-017: this loop, not the scan that may precede it, is the genuinely
  // slow part of a redefine — each page does several native round trips
  // (insert/delete/reload/re-read/insert-link) per reference, plus one
  // createElement call per stroke per reference inside updateRefsOnPage
  // itself (buildStroke) — granular enough to report per-reference
  // progress, not just per-page.
  let pageGroupIdx = 0;
  const totalPageGroups = refsByPage.size;
  for (const [refPage, refs] of refsByPage) {
    pageGroupIdx++;
    await updateRefsOnPage(filePath, refPage, currentPage, defPage, symbolId, refs, validNew, pageGroupIdx, totalPageGroups);
  }

  await upsertSymbol(filePath, {...sym, previewPath: undefined});

  await reloadNote();

  // 12. Capture the preview from the rebuilt term ink — its ≝ has been
  // moved clear of it by now, wherever the user wrote (B-090).
  const previewPath = await captureTermPreview(filePath, defPage, symbolId, 'renameAction', newDefStrokeCount);
  if (previewPath) await upsertSymbol(filePath, {...sym, previewPath});
  // B-097: no new preview → drop the old ink's image too.
  else await deletePreviewPng('renameAction', symbolId);

  // [B-027] correlates with the parked native-crash investigation — a
  // crash recurring shortly after this line narrows the trigger to this
  // action's write tail (reloadFile above).
  console.log(`${LOG} renameAction: [B-027] id=${symbolId} defPage=${defPage} refs=${sym.refs.length}`);
  forgetUsages(filePath, symbolId); // CR-001: references were rebuilt
  return null;
}

// REQ-163 (CR-058): Repair terms rebuilds references lying off the page —
// a fresh copy of the term's current ink at the same place, kept on the
// page (REQ-049) and linked, as a redefine does. Nothing is lost: the copy
// looks the same.
export async function rebuildReferences(
  filePath: string,
  refPage: number,
  currentPage: number,
  defPage: number,
  symbolId: string,
  refIds: string[],
): Promise<void> {
  const own = await resolveSymbolElementsOnPage(filePath, defPage, symbolId, ['def', 'defm']);
  const strokes = (await Promise.all(own.map(te => serializeStroke(te.el)))).filter((x): x is NonNullable<typeof x> => x !== null);
  if (strokes.length === 0) return;
  console.warn(`${LOG} rebuildReferences: page=${refPage} refs=${refIds.join(',')}`);
  await updateRefsOnPage(filePath, refPage, currentPage, defPage, symbolId, refIds.map(refId => ({page: refPage, refId})), strokes, 1, 1);
}

// Replace every reference instance on one page with the new ink at each
// ref's own old position (CR-007 round 2: batches all refs sharing a page
// into one insert/delete/link-insert round trip each, instead of one set
// per reference — still fully sequential across different pages' groups).
async function updateRefsOnPage(
  filePath: string,
  refPage: number,
  currentPage: number,
  defPage: number,
  symbolId: string,
  refs: RefLocation[],
  newDefStrokes: SerializedStroke[],
  pageGroupIdx: number,
  totalPageGroups: number,
): Promise<void> {
  // A. Get ref page size (once for every ref on this page).
  const refPageSize = await getPageSizeOrDefault(filePath, refPage);
  const refMaxX = PointUtils.getRealMaxX(refPageSize);
  const refMaxY = PointUtils.getRealMaxY(refPageSize);

  // B. One getElements for the whole page, reused to resolve every ref's
  // own old strokes + old stroke-link (B-024: the link has no tag
  // connecting it to specific strokes other than TD_REFLINK itself, so
  // it must be found now, before anything is mutated).
  const refPageRes: any = await getElements(filePath, refPage);
  const refPageEls: any[] = refPageRes?.success ? (refPageRes.result ?? []) : [];
  const parsed = refPageEls.map(el => ({el, numInPage: el.numInPage as number, tag: parseTag(el?.userData)}));

  const newBboxOnRef = strokesBoundingBoxEMR(newDefStrokes, refPageSize);
  const allNewRefEls: any[] = [];
  interface PerRef { refId: string; copies: number; oldNums: number[] }
  const perRef: PerRef[] = [];

  let refIdx = 0;
  for (const ref of refs) {
    refIdx++;
    // CR-017: per-reference granularity, not just per-page — buildStroke
    // below makes one native createElement call per stroke per reference,
    // genuinely the finest-grained real work happening here.
    updateBusyText(`Updating reference ${refIdx} of ${refs.length} (page ${pageGroupIdx} of ${totalPageGroups} pages with references)…`);
    // B-072: broadened to 'refpad' too, or a stale padding dot from a
    // previous CR-041/CR-042 insert would survive every redefine untouched.
    const oldTagged = parsed.filter(te => (te.tag.kind === 'ref' || te.tag.kind === 'refpad') && te.tag.id === symbolId && te.tag.refId === ref.refId);
    if (oldTagged.length === 0) {
      console.warn(`${LOG} updateRefsOnPage: no strokes for refId=${ref.refId} page=${refPage} — skipping`);
      continue;
    }
    const oldLinkTagged = parsed.filter(te => te.tag.kind === 'reflink' && te.tag.id === symbolId && te.tag.refId === ref.refId);

    // C. Get old ref bbox for placement — its ink only: the padding dot sits
    // past the ink, so anchoring on it shifted the reference by the dot's
    // offset on every redefine (B-085: references drifted off the page).
    const oldInk = oldTagged.some(te => te.tag.kind === 'ref') ? oldTagged.filter(te => te.tag.kind === 'ref') : oldTagged;
    const oldSerialized = (
      await Promise.all(oldInk.map(te => serializeStroke(te.el)))
    ).filter((s): s is NonNullable<typeof s> => s !== null);
    const oldRefBbox = strokesBoundingBoxEMR(oldSerialized, refPageSize);

    // D. Compute this ref's own placement delta — kept on the page (REQ-049).
    // Anchored on the old reference's top-left corner (B-096): EMR min x is
    // the top, EMR max y the left (EMR y runs right to left on screen), so
    // a longer term grows to the right, like text.
    let emrDelta =
      newBboxOnRef && oldRefBbox
        ? {x: oldRefBbox.minX - newBboxOnRef.minX, y: oldRefBbox.maxY - newBboxOnRef.maxY}
        : {x: 0, y: 0};
    if (newBboxOnRef) {
      const fit = shiftIntoPage({
        minX: newBboxOnRef.minX + emrDelta.x, minY: newBboxOnRef.minY + emrDelta.y,
        maxX: newBboxOnRef.maxX + emrDelta.x, maxY: newBboxOnRef.maxY + emrDelta.y,
      }, {maxX: refMaxX, maxY: refMaxY});
      emrDelta = {x: emrDelta.x + fit.x, y: emrDelta.y + fit.y};
    }

    // E. Build this ref's new strokes, collected into the shared batch.
    // B-102: all of the term's strokes or none — a partial copy would
    // replace the reference's ink with less than the term.
    const refTag = buildRefTag(symbolId, ref.refId);
    const refEls: any[] = [];
    for (const stroke of newDefStrokes) {
      const el = await buildStroke(stroke, refPage, refTag, emrDelta, refPageSize);
      if (el) refEls.push(el);
    }
    if (refEls.length < newDefStrokes.length) {
      console.warn(`${LOG} updateRefsOnPage: failed to build strokes refId=${ref.refId} — reference left as it was`);
      continue;
    }
    // CR-042: same padding dot CR-041 gives freshly-inserted references —
    // without this, a reference reverts to the tighter, pre-CR-041
    // underline width on every redefine, since this rebuild always copies
    // fresh ink from the definition's own current strokes, which never
    // include a dot themselves.
    if (newBboxOnRef) {
      const dotEl = await buildRefPaddingDotEl(newBboxOnRef, refMaxX, refMaxY, refPageSize, newDefStrokes[0], refPage, buildRefPadTag(symbolId, ref.refId), emrDelta);
      if (dotEl) refEls.push(dotEl);
    }
    allNewRefEls.push(...refEls);
    perRef.push({refId: ref.refId, copies: refEls.length,
      oldNums: [...oldTagged.map(te => te.numInPage), ...oldLinkTagged.map(te => te.numInPage)]});
  }

  if (allNewRefEls.length === 0) return;

  // F. One batched insert (crash-safe: before delete), one batched delete,
  // for every ref on this page at once. (replaceElements was tried here
  // instead — see DECISIONS.md/SDK_DOC.md: it fails with the same error
  // 502 "Invalid element index for the link" as modifyElements does when
  // a stroke-link and strokes are batched together, confirmed on-device.)
  // Save before writing: the term's old ink may just have been deleted from
  // this very page (refs on the term's own page), and an insert right after
  // an unsaved delete can land nothing (B-079) — the reference would vanish.
  await PluginNoteAPI.saveCurrentNote();
  // B-102: a reference whose copy didn't land keeps its old ink and link.
  const ofRef = (refId: string) => (el: any) => {
    const t = parseTag(el?.userData);
    return (t.kind === 'ref' || t.kind === 'refpad') && t.id === symbolId && t.refId === refId;
  };
  const landed = await insertCopies(filePath, refPage, allNewRefEls,
    perRef.map(r => ({matches: ofRef(r.refId), copies: r.copies})), refPageRes?.success ? refPageEls : undefined);
  const done = perRef.filter((_, i) => landed[i]);
  if (done.length === 0) return;
  await PluginFileAPI.deleteElements(filePath, refPage, done.flatMap(r => r.oldNums));

  // G. Link every reference on this page — CR-058: the shared writer
  // (saves after the delete above, waits for the new strokes, verifies).
  if (refPage === currentPage) {
    await reloadNote(); // immediate visual refresh on this page
  }
  await linkReferences(filePath, refPage, done.map(info => ({symbolId, refId: info.refId, destPage: defPage})));

  // H. The next tap on this page reads its tap areas fresh (B-094).
  invalidatePage(refPage);
}
