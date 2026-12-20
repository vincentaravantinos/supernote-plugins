import {PluginFileAPI, PluginCommAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG, ELEMENT_TYPES} from '../constants';
import {buildDefTag, buildDefmTag, parseTag} from '../utils/tags';
import {
  serializeStroke, buildStroke, serializedScreenRect, buildDefMarkEl, buildDefLineEl,
  getPageSizeOrDefault, capturePreviewPng, defMarkFitsRight,
} from '../utils/elementSerializer';
import {RIGHT_EDGE_REFUSAL, INK_NOT_COPIED_REFUSAL, INK_KEPT_FAILURE, LASSO_LOST_REFUSAL} from './refusals';
import {insertCopies} from './insertCopies';
import {upsertSymbol} from './symbolTable';
import {invalidatePage} from './refRectCache';
import {getElements} from './resolve';
import {resolveLassoAfterSave, movedStrokes} from './lassoAfterSave';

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
  // B-102: every lassoed stroke is deleted below — each needs its copy.
  if (validStrokes.length < strokes.length) return INK_NOT_COPIED_REFUSAL;

  // REQ-014: no room for the ≝ right of the ink → refuse before any write.
  const lassoRect = serializedScreenRect(validStrokes, pageSize);
  if (lassoRect && !defMarkFitsRight(lassoRect, pageSize)) return RIGHT_EDGE_REFUSAL;

  // While the lasso is still active.
  const previewPath = await capturePreviewPng('defineAction', id);

  // Dismiss the lasso and save before writing to the file.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();
  // B-105: the save may have renumbered the lassoed ink.
  const lassoed = await resolveLassoAfterSave(filePath, page, strokes, validStrokes);
  if (!lassoed) return LASSO_LOST_REFUSAL; // nothing written yet
  // A lasso dragged before Define: the term is made where the ink is now.
  const ink = movedStrokes(validStrokes, lassoed.moved);
  const screenRect = serializedScreenRect(ink, pageSize);
  if (screenRect && !defMarkFitsRight(screenRect, pageSize)) return RIGHT_EDGE_REFUSAL;

  // First stroke = anchor (TD_DEF), the rest members.
  const newEls: any[] = [];
  for (let i = 0; i < ink.length; i++) {
    const userData = i === 0 ? buildDefTag(id) : buildDefmTag(id);
    const el = await buildStroke(ink[i], page, userData, {x: 0, y: 0}, pageSize);
    if (!el) return INK_NOT_COPIED_REFUSAL; // B-102: nothing written yet
    newEls.push(el);
  }

  const markEl = screenRect ? await buildDefMarkEl(id, screenRect, page, pageSize) : null;
  if (markEl) newEls.push(markEl);

  const lineEl = screenRect ? await buildDefLineEl(id, screenRect, page, pageSize) : null;
  if (lineEl) newEls.push(lineEl);

  // Insert before delete (crash-safe), and delete the
  // originals only once every copy is on the page (B-102). The id is new,
  // so nothing on the page carries it yet.
  const isOwn = (el: any) => { const t = parseTag(el?.userData); return (t.kind === 'def' || t.kind === 'defm') && t.id === id; };
  const [landed] = await insertCopies(filePath, page, newEls, [{matches: isOwn, copies: validStrokes.length}], []);
  if (!landed) {
    // Whatever did land carries the fresh id only — safe to take back.
    const res: any = await getElements(filePath, page);
    const stray = res?.success
      ? (res.result ?? []).filter((el: any) => { const t = parseTag(el?.userData); return 'id' in t && t.id === id; })
      : [];
    if (stray.length > 0) await PluginFileAPI.deleteElements(filePath, page, stray.map((el: any) => el.numInPage as number));
    return INK_KEPT_FAILURE;
  }

  await PluginFileAPI.deleteElements(filePath, page, lassoed.nums);

  // B-054: or a tap on the new term misses until the page is re-read.
  invalidatePage(page);

  await upsertSymbol(filePath, {id, defPage: page, refs: [], previewPath});

  // Reload so the new elements render.
  await reloadNote();

  // [B-027] parked native crash: this line marks the end of the writes.
  console.log(`${LOG} defineAction: [B-027] defined id=${id} page=${page} preview=${!!previewPath}`);
  return null;
}
