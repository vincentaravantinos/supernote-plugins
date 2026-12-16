import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PointUtils} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG} from '../constants';
import {OrphanRefLocation} from '../model/types';
import {buildDefTag, buildDefmTag, parseTag} from '../utils/tags';
import {
  serializeStroke, buildStroke, strokesBoundingBoxEMR, buildDefMarkEl, buildDefLineEl,
  emrBboxToScreenRect, getPageSizeOrDefault,
} from '../utils/elementSerializer';
import {upsertSymbol, findOrphanedReferences} from './symbolTable';
import {resolveSymbolElementsOnPage, getElements} from './resolve';
import {captureTermPreview} from './termPreview';
import {invalidatePage} from './refRectCache';
import {linkReferences} from './refLinks';
import {updateBusyText} from './pickerBridge';
import {forgetOrphanGroup} from './resultLists';

// CR-004: recreate an orphaned term from one of its references.
// `sourceStrokes`: that reference's own strokes, from the lasso — not looked
// up by tag, which pasted copies share (B-042).
export async function recoverOrphanAction(
  filePath: string,
  page: number,
  symbolId: string,
  sourceStrokes: any[],
): Promise<string | null> {
  // Before any write: is it still orphaned, and which references does it have?
  const {groups, inconclusive, defContentPagesById} = await findOrphanedReferences(filePath);
  if (inconclusive) {
    return 'Could not scan the note reliably right now — please try again.';
  }
  const group = groups.find(g => g.symbolId === symbolId);
  if (!group) {
    return 'No orphaned references found for this term — it may already have been resolved.';
  }

  const serialized = await Promise.all(sourceStrokes.map(serializeStroke));
  const validStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (validStrokes.length === 0) return 'Failed to read reference stroke data.';

  // REQ-114 (B-061): the old definition must not come back with the term,
  // whatever page it is on. This page's is read before any write; the other
  // pages' just before being untagged.
  const staleContentLocations = defContentPagesById.get(symbolId) ?? [];
  const otherStaleContentPages = [...new Set(staleContentLocations.map(l => l.page))].filter(p => p !== page);
  const staleContentOnRecoveryPage = await resolveSymbolElementsOnPage(filePath, page, symbolId, ['defcontent']);

  // Centred, like a new reference (REQ-098).
  const pageSize = await getPageSizeOrDefault(filePath, page);
  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);

  const bbox = strokesBoundingBoxEMR(validStrokes, pageSize);
  const emrDelta = bbox
    ? {
        x: Math.round(pageMaxX / 2 - (bbox.minX + bbox.maxX) / 2),
        y: Math.round(pageMaxY / 2 - (bbox.minY + bbox.maxY) / 2),
      }
    : {x: 0, y: 0};

  // Save before mutating.
  await PluginNoteAPI.saveCurrentNote();

  // Term strokes, ≝ and underline, as defineAction builds them.
  const newDefEls: any[] = [];
  for (let i = 0; i < validStrokes.length; i++) {
    const userData = i === 0 ? buildDefTag(symbolId) : buildDefmTag(symbolId);
    const el = await buildStroke(validStrokes[i], page, userData, emrDelta, pageSize);
    if (el) newDefEls.push(el);
  }
  if (newDefEls.length === 0) return 'Failed to build new term strokes.';

  const newPlacedBbox = bbox ? {
    minX: bbox.minX + emrDelta.x, minY: bbox.minY + emrDelta.y,
    maxX: bbox.maxX + emrDelta.x, maxY: bbox.maxY + emrDelta.y,
  } : null;
  const newScreenRect = newPlacedBbox
    ? emrBboxToScreenRect(newPlacedBbox, pageSize, 0)
    : null;
  const markEl = newScreenRect ? await buildDefMarkEl(symbolId, newScreenRect, page, pageSize) : null;
  if (markEl) newDefEls.push(markEl);
  const lineEl = newScreenRect ? await buildDefLineEl(symbolId, newScreenRect, page, pageSize) : null;
  if (lineEl) newDefEls.push(lineEl);

  // Nothing old to delete: the source reference keeps its ink (REQ-099).
  const insRes: any = await PluginFileAPI.insertElements(filePath, page, newDefEls);
  if (!insRes?.success) {
    console.error(`${LOG} recoverOrphanAction: insertElements(def) failed`, insRes);
    return 'Failed to insert new term strokes.';
  }

  // REQ-114: untag, never delete — it's the user's ink.
  const staleContentGroups: Array<{contentPage: number; els: any[]}> = [
    {contentPage: page, els: staleContentOnRecoveryPage.map(t => t.el)},
  ];
  for (const contentPage of otherStaleContentPages) {
    const tagged = await resolveSymbolElementsOnPage(filePath, contentPage, symbolId, ['defcontent']);
    staleContentGroups.push({contentPage, els: tagged.map(t => t.el)});
  }
  for (const {contentPage, els} of staleContentGroups) {
    if (els.length === 0) continue;
    for (const el of els) el.userData = '';
    const untagRes: any = await PluginFileAPI.modifyElements(filePath, contentPage, els);
    if (!untagRes?.success) {
      console.error(`${LOG} recoverOrphanAction: modifyElements (untag stale content) failed page=${contentPage}`, untagRes);
      return 'Failed to clear stale definition.';
    }
  }

  // B-054: this page was cached when the reference was lassoed; without this
  // a tap on the new term misses.
  invalidatePage(page);
  await reloadNote();

  // The new term is on the shown page, as the capture needs.
  let previewPath: string | undefined;
  if (newPlacedBbox) {
    const isOwnInk = (el: any) => {
      const t = parseTag(el?.userData);
      return (t.kind === 'def' || t.kind === 'defm') && t.id === symbolId;
    };
    previewPath = await captureTermPreview(filePath, page, symbolId, 'recoverOrphanAction', newDefEls.filter(isOwnInk).length);
  }

  // Relink every reference and clear its ⚠, page by page (CR-007).
  const refsByPage = new Map<number, OrphanRefLocation[]>();
  for (const ref of group.refs) {
    const list = refsByPage.get(ref.page) ?? [];
    list.push(ref);
    refsByPage.set(ref.page, list);
  }
  // CR-017: several native round trips per page — the slow part.
  let pageGroupIdx = 0;
  const totalPageGroups = refsByPage.size;
  for (const [refPage, refs] of refsByPage) {
    pageGroupIdx++;
    await relinkRefsOnPage(filePath, refPage, page, symbolId, refs, pageGroupIdx, totalPageGroups);
  }

  // healTable had dropped the term while it was orphaned.
  await upsertSymbol(filePath, {
    id: symbolId, defPage: page,
    refs: group.refs.map(r => ({page: r.page, refId: r.refId})),
    previewPath,
  });

  await reloadNote();

  forgetOrphanGroup(filePath, symbolId); // CR-001: resolved by the plugin itself
  console.log(`${LOG} recoverOrphanAction: recovered id=${symbolId} defPage=${page} refs=${group.refs.length}`);
  return null;
}

// Points one page's references at the recovered term and removes its ⚠ there.
// Their ink is never touched (REQ-099).
async function relinkRefsOnPage(
  filePath: string,
  refPage: number,
  newDefPage: number,
  symbolId: string,
  refs: OrphanRefLocation[],
  pageGroupIdx: number,
  totalPageGroups: number,
): Promise<void> {
  updateBusyText(`Relinking ${refs.length} reference(s) (page ${pageGroupIdx} of ${totalPageGroups} pages with references)…`);
  const res: any = await getElements(filePath, refPage);
  const warnNums = (res?.success ? (res.result ?? []) : [])
    .filter((el: any) => { const t: any = parseTag(el?.userData); return t.kind === 'warn' && t.id === symbolId; })
    .map((el: any) => el.numInPage as number);
  if (warnNums.length > 0) await PluginFileAPI.deleteElements(filePath, refPage, warnNums);
  const refIds = [...new Set(refs.map(r => r.refId))];
  await linkReferences(filePath, refPage, refIds.map(refId => ({symbolId, refId, destPage: newDefPage})));
}
