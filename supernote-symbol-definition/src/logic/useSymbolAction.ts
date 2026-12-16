import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PointUtils} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG, ELEMENT_TYPES} from '../constants';
import {SymbolTable} from '../model/types';
import {buildRefTag, buildRefPadTag, makeRefId} from '../utils/tags';
import {serializeStroke, buildStroke, strokesBoundingBoxEMR, buildRefPaddingDotEl, getPageSizeOrDefault} from '../utils/elementSerializer';
import {addRef} from './symbolTable';
import {resolveSymbolElementsOnPage} from './resolve';
import {showBusy} from './pickerBridge';
import {invalidatePage} from './refRectCache';
import {linkReferences} from './refLinks';
import {forgetUsages} from './resultLists';

// CR-055: inserts a reference to the term chosen in the Terms picker (the
// picker itself is opened by handleTermsButton).
export async function insertReferenceAction(
  filePath: string,
  currentPage: number,
  table: SymbolTable,
  selectedId: string,
): Promise<string | null> {
  showBusy();

  const sym = table.symbols.find(s => s.id === selectedId);
  if (!sym) return 'Term not found.';

  const defTagged = await resolveSymbolElementsOnPage(
    filePath, sym.defPage, sym.id, ['def', 'defm'],
  );
  if (defTagged.length === 0) {
    return `Term not found on page ${sym.defPage + 1} — it may have been deleted.`;
  }

  const serialized = await Promise.all(defTagged.map(te => serializeStroke(te.el)));
  const defStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (defStrokes.length === 0) return 'Failed to read term stroke data.';

  const pageSize = await getPageSizeOrDefault(filePath, currentPage);

  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);

  // Centred on the page (REQ-021): the strokes' bbox centre to the page's.
  const bbox = strokesBoundingBoxEMR(defStrokes, pageSize);
  const emrDelta = bbox
    ? {
        x: Math.round(pageMaxX / 2 - (bbox.minX + bbox.maxX) / 2),
        y: Math.round(pageMaxY / 2 - (bbox.minY + bbox.maxY) / 2),
      }
    : {x: 0, y: 0};

  // Save before mutating.
  await PluginNoteAPI.saveCurrentNote();

  const refId = makeRefId();
  const refTag = buildRefTag(sym.id, refId);
  const refEls: any[] = [];
  for (const stroke of defStrokes) {
    const el = await buildStroke(stroke, currentPage, refTag, emrDelta, pageSize);
    if (el) refEls.push(el);
  }
  if (refEls.length === 0) return 'Failed to build reference strokes.';

  // CR-041: widens the underline. Tagged TD_REFPAD so recovery doesn't take
  // it for the term's ink (B-072); the link still covers it.
  if (bbox) {
    const dotEl = await buildRefPaddingDotEl(bbox, pageMaxX, pageMaxY, pageSize, defStrokes[0], currentPage, buildRefPadTag(sym.id, refId), emrDelta);
    if (dotEl) refEls.push(dotEl);
  }

  // Strokes before the link that covers them.
  const insRes: any = await PluginFileAPI.insertElements(filePath, currentPage, refEls);
  if (!insRes?.success) {
    console.error(`${LOG} useSymbolAction: insertElements(strokes) failed`, insRes);
    return 'Failed to insert reference strokes.';
  }

  // Reload, so the link writer finds the new strokes.
  await reloadNote();

  await linkReferences(filePath, currentPage, [{symbolId: sym.id, refId, destPage: sym.defPage}]);

  await addRef(filePath, sym.id, {page: currentPage, refId});
  forgetUsages(filePath, sym.id); // CR-001: next Find Usages rescans

  // Final reload so link and strokes render.
  await reloadNote();

  // The next tap reads this page's tap areas fresh (B-094).
  invalidatePage(currentPage);

  // [B-027] parked native crash: this line marks the end of the writes.
  console.log(`${LOG} useSymbolAction: [B-027] inserted ref=${refId} sym=${sym.id} page=${currentPage}`);
  return null;
}
