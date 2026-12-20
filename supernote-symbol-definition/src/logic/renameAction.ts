import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PointUtils} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG} from '../constants';
import {SerializedStroke, SymbolTable, RefLocation} from '../model/types';
import {buildDefTag, buildDefmTag, buildRefTag, buildRefPadTag, parseTag} from '../utils/tags';
import {
  serializeStroke, buildStroke, strokesBoundingBoxEMR, buildDefMarkEl, buildDefLineEl,
  buildRefPaddingDotEl, serializedScreenRect, getPageSizeOrDefault, defMarkFitsRight, deletePreviewPng,
} from '../utils/elementSerializer';
import {RIGHT_EDGE_REFUSAL, INK_NOT_COPIED_REFUSAL, INK_KEPT_FAILURE, LASSO_LOST_REFUSAL} from './refusals';
import {insertCopies} from './insertCopies';
import {getOrCreateTable, upsertSymbol} from './symbolTable';
import {resolveSymbolElementsOnPage, resolveSymbolElementsOnPageChecked, getElements} from './resolve';
import {resolveLassoAfterSave, movedStrokes} from './lassoAfterSave';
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

  // Serialize before any mutation.
  const serialized = await Promise.all(newElements.map(el => serializeStroke(el)));
  const validNew = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (validNew.length === 0) return 'Failed to read new stroke data.';
  // B-102: every lassoed stroke is deleted below — each needs its copy.
  if (validNew.length < newElements.length) return INK_NOT_COPIED_REFUSAL;

  // REQ-014: no room for the ≝ right of the new ink → refuse before any write.
  const lassoRect = serializedScreenRect(validNew, defPageSize);
  if (lassoRect && !defMarkFitsRight(lassoRect, defPageSize)) return RIGHT_EDGE_REFUSAL;

  // The old ink may be gone already (erase-first redefine); only if the ≝ is
  // gone too is the term really not here.
  const termKinds: Array<'def' | 'defm' | 'defmark' | 'defline'> = ['def', 'defm', 'defmark', 'defline'];
  const preSave = await resolveSymbolElementsOnPage(filePath, defPage, symbolId, termKinds);
  if (!preSave.some(t => t.tag.kind === 'def' || t.tag.kind === 'defm' || t.tag.kind === 'defmark')) {
    return `Term not found on page ${defPage + 1} — it may have been deleted.`;
  }

  // B-096: the new ink stays where it was written.
  const noMove = {x: 0, y: 0};

  // Dismiss the lasso and save before writing to the file.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();
  // B-105: the save may have renumbered the lassoed ink (old or new), so
  // every number deleted below comes from after it.
  const lassoed = await resolveLassoAfterSave(filePath, defPage, newElements, validNew);
  if (!lassoed) return LASSO_LOST_REFUSAL; // nothing written yet
  // A lasso dragged before Redefine: the term is made where the ink is now.
  const newInk = movedStrokes(validNew, lassoed.moved);
  const newScreenRect = serializedScreenRect(newInk, defPageSize);
  if (newScreenRect && !defMarkFitsRight(newScreenRect, defPageSize)) return RIGHT_EDGE_REFUSAL;
  const oldTerm = await resolveSymbolElementsOnPageChecked(filePath, defPage, symbolId, termKinds);
  if (!oldTerm.success) return INK_KEPT_FAILURE;
  const allOldTagged = oldTerm.elements;

  const newDefEls: any[] = [];
  for (let i = 0; i < newInk.length; i++) {
    const userData = i === 0 ? buildDefTag(symbolId) : buildDefmTag(symbolId);
    const el = await buildStroke(newInk[i], defPage, userData, noMove, defPageSize);
    if (!el) return INK_NOT_COPIED_REFUSAL; // B-102: nothing written yet
    newDefEls.push(el);
  }
  const newDefStrokeCount = newDefEls.length;

  const newMarkEl = newScreenRect
    ? await buildDefMarkEl(symbolId, newScreenRect, defPage, defPageSize)
    : null;
  if (newMarkEl) newDefEls.push(newMarkEl);

  const newLineEl = newScreenRect
    ? await buildDefLineEl(symbolId, newScreenRect, defPage, defPageSize)
    : null;
  if (newLineEl) newDefEls.push(newLineEl);

  // Insert before delete (crash-safe); nothing is
  // deleted, on this page or any reference's, unless they all landed (B-102).
  const isOwn = (el: any) => { const t = parseTag(el?.userData); return (t.kind === 'def' || t.kind === 'defm') && t.id === symbolId; };
  const [defLanded] = await insertCopies(filePath, defPage, newDefEls, [{matches: isOwn, copies: newDefStrokeCount}]);
  if (!defLanded) return INK_KEPT_FAILURE;

  // Old strokes, ≝ and underline, plus the raw new strokes just copied.
  // (Old ink kept in the lasso is in both lists.)
  const toDelete = new Set([...allOldTagged.map(t => t.numInPage), ...lassoed.nums]);
  await PluginFileAPI.deleteElements(filePath, defPage, [...toDelete]);

  // B-054: or a tap on the new ink misses. The loop below only covers pages
  // with references.
  invalidatePage(defPage);

  // One page at a time, its references batched (CR-007).
  const refsByPage = new Map<number, RefLocation[]>();
  for (const ref of sym.refs) {
    const list = refsByPage.get(ref.page) ?? [];
    list.push(ref);
    refsByPage.set(ref.page, list);
  }
  // CR-017: the slow part of a redefine, so it reports progress.
  let pageGroupIdx = 0;
  const totalPageGroups = refsByPage.size;
  for (const [refPage, refs] of refsByPage) {
    pageGroupIdx++;
    await updateRefsOnPage(filePath, refPage, currentPage, defPage, symbolId, refs, validNew, pageGroupIdx, totalPageGroups);
  }

  await upsertSymbol(filePath, {...sym, previewPath: undefined});

  await reloadNote();

  // Captured from the rebuilt ink: its ≝ is clear of it by now, wherever the
  // user wrote (B-090).
  const previewPath = await captureTermPreview(filePath, defPage, symbolId, 'renameAction', newDefStrokeCount);
  if (previewPath) await upsertSymbol(filePath, {...sym, previewPath});
  // B-097: no new preview → drop the old ink's image too.
  else await deletePreviewPng('renameAction', symbolId);

  // [B-027] parked native crash: this line marks the end of the writes.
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

// Replaces every listed reference on one page with the new ink, in one insert
// and one delete for the whole page (CR-007).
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
  const refPageSize = await getPageSizeOrDefault(filePath, refPage);
  const refMaxX = PointUtils.getRealMaxX(refPageSize);
  const refMaxY = PointUtils.getRealMaxY(refPageSize);

  // One read for every reference's old strokes and link, before any write.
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
    updateBusyText(`Updating reference ${refIdx} of ${refs.length} (page ${pageGroupIdx} of ${totalPageGroups} pages with references)…`);
    // B-072: the padding dot too, or the old one would stay.
    const oldTagged = parsed.filter(te => (te.tag.kind === 'ref' || te.tag.kind === 'refpad') && te.tag.id === symbolId && te.tag.refId === ref.refId);
    if (oldTagged.length === 0) {
      console.warn(`${LOG} updateRefsOnPage: no strokes for refId=${ref.refId} page=${refPage} — skipping`);
      continue;
    }
    const oldLinkTagged = parsed.filter(te => te.tag.kind === 'reflink' && te.tag.id === symbolId && te.tag.refId === ref.refId);

    // Old position from the ink only: the padding dot sits past it, so
    // anchoring on it shifted the reference on every redefine (B-085).
    const oldInk = oldTagged.some(te => te.tag.kind === 'ref') ? oldTagged.filter(te => te.tag.kind === 'ref') : oldTagged;
    const oldSerialized = (
      await Promise.all(oldInk.map(te => serializeStroke(te.el)))
    ).filter((s): s is NonNullable<typeof s> => s !== null);
    const oldRefBbox = strokesBoundingBoxEMR(oldSerialized, refPageSize);

    // Kept on the page (REQ-049), anchored on the old reference's top-left
    // corner (B-096): EMR min x is the top, EMR max y the left (EMR y runs
    // right to left on screen), so a longer term grows to the right, like text.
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
    // CR-042: the term's ink has no padding dot, so each rebuild adds one.
    if (newBboxOnRef) {
      const dotEl = await buildRefPaddingDotEl(newBboxOnRef, refMaxX, refMaxY, refPageSize, newDefStrokes[0], refPage, buildRefPadTag(symbolId, ref.refId), emrDelta);
      if (dotEl) refEls.push(dotEl);
    }
    allNewRefEls.push(...refEls);
    perRef.push({refId: ref.refId, copies: refEls.length,
      oldNums: [...oldTagged.map(te => te.numInPage), ...oldLinkTagged.map(te => te.numInPage)]});
  }

  if (allNewRefEls.length === 0) return;

  // Insert before delete (crash-safe). Not replaceElements: it fails with 502
  // when a link and its strokes are batched (SDK_DOC.md, DECISIONS.md).
  // Save first: the term's old ink may just have been deleted from this page,
  // and an insert after an unsaved delete can land nothing (B-079).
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

  if (refPage === currentPage) {
    await reloadNote(); // immediate visual refresh on this page
  }
  await linkReferences(filePath, refPage, done.map(info => ({symbolId, refId: info.refId, destPage: defPage})));

  // The next tap reads this page's tap areas fresh (B-094).
  invalidatePage(refPage);
}
