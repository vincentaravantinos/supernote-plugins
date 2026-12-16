import {PluginFileAPI, PluginCommAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG, ELEMENT_TYPES} from '../constants';
import {buildDefTag, buildDefmTag, parseTag} from '../utils/tags';
import {
  serializeStroke, buildStroke, strokesBoundingBoxEMR, buildDefMarkEl, buildDefLineEl,
  emrBboxToScreenRect, getPageSizeOrDefault, capturePreviewPng, defMarkFitsRight,
} from '../utils/elementSerializer';
import {RIGHT_EDGE_REFUSAL} from './refusals';
import {upsertSymbol} from './symbolTable';
import {invalidatePage} from './refRectCache';

function makeSymbolId(): string {
  return 'sym_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export async function defineAction(
  filePath: string,
  page: number,
  elements: any[],
): Promise<string | null> {
  // Only untagged strokes; anything else is refused below.
  const strokes = elements.filter(
    e => e?.type === ELEMENT_TYPES.STROKE && parseTag(e?.userData).kind === 'unknown',
  );
  const skipped = elements.length - strokes.length;
  if (strokes.length === 0) return 'No strokes in selection — please lasso handwriting.';
  // REQ-141: refuse a mixed selection, don't silently drop the rest.
  if (skipped > 0) return `Lasso only handwriting to define a term — ${skipped} non-stroke element(s) were also selected.`;

  const id = makeSymbolId();

  const pageSize = await getPageSizeOrDefault(filePath, page);

  // Serialize before any mutation.
  const serialized = await Promise.all(strokes.map(serializeStroke));
  const validStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (validStrokes.length === 0) return 'Failed to read stroke data.';

  // REQ-014: no room for the ≝ right of the ink → refuse before any write.
  const emrBbox    = strokesBoundingBoxEMR(validStrokes, pageSize);
  const screenRect = emrBbox ? emrBboxToScreenRect(emrBbox, pageSize, 0) : null;
  if (screenRect && !defMarkFitsRight(screenRect, pageSize)) return RIGHT_EDGE_REFUSAL;

  // While the lasso is still active.
  const previewPath = await capturePreviewPng('defineAction', id);

  // Dismiss the lasso and save before writing to the file.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  // First stroke = anchor (TD_DEF), the rest members.
  const newEls: any[] = [];
  for (let i = 0; i < validStrokes.length; i++) {
    const userData = i === 0 ? buildDefTag(id) : buildDefmTag(id);
    const el = await buildStroke(validStrokes[i], page, userData, {x: 0, y: 0}, pageSize);
    if (el) newEls.push(el);
  }
  if (newEls.length === 0) return 'Failed to build replacement strokes.';

  const markEl = screenRect ? await buildDefMarkEl(id, screenRect, page, pageSize) : null;
  if (markEl) newEls.push(markEl);

  const lineEl = screenRect ? await buildDefLineEl(id, screenRect, page, pageSize) : null;
  if (lineEl) newEls.push(lineEl);

  // Insert before delete (crash-safe).
  const insRes: any = await PluginFileAPI.insertElements(filePath, page, newEls);
  if (!insRes?.success) {
    console.error(`${LOG} defineAction: insertElements failed`, insRes);
    return 'Failed to insert term strokes.';
  }

  const originalNums = strokes.map((e: any) => e.numInPage as number);
  await PluginFileAPI.deleteElements(filePath, page, originalNums);

  // B-054: or a tap on the new term misses until the page is re-read.
  invalidatePage(page);

  await upsertSymbol(filePath, {id, defPage: page, refs: [], previewPath});

  // Reload so the new elements render.
  await reloadNote();

  // [B-027] parked native crash: this line marks the end of the writes.
  console.log(`${LOG} defineAction: [B-027] defined id=${id} page=${page} preview=${!!previewPath}`);
  return null;
}
