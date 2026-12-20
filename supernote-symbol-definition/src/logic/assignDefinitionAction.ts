import {PluginFileAPI, PluginCommAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG} from '../constants';
import {buildDefContentTag} from '../utils/tags';
import {serializeStroke, buildStroke, getPageSizeOrDefault} from '../utils/elementSerializer';
import {getOrCreateTable} from './symbolTable';
import {parseTag} from '../utils/tags';
import {insertCopies} from './insertCopies';
import {INK_NOT_COPIED_REFUSAL, INK_KEPT_FAILURE, LASSO_LOST_REFUSAL} from './refusals';
import {resolveSymbolElementsOnPageChecked} from './resolve';
import {resolveLassoAfterSave, movedStrokes} from './lassoAfterSave';

// Assigns a definition to a term, or detaches it (empty contentStrokes,
// REQ-440). The caller (index.ts) has already filtered contentStrokes to the
// strokes that become the definition.
//
// Never modifyElements the lasso's own elements: their numInPage may not
// match getElements', so the write can hit another element and still report
// success (SDK_DOC.md). Instead insert tagged copies, then delete the
// originals (by their numbers after the save, B-105).
export async function assignDefinitionAction(
  filePath: string,
  page: number,
  symbolId: string,
  contentStrokes: any[],
): Promise<string | null> {
  const table = await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return 'Term not found — it may have been deleted.';

  const pageSize = await getPageSizeOrDefault(filePath, page);

  // Serialize before any mutations.
  const serialized = await Promise.all(contentStrokes.map(serializeStroke));
  const validStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  // B-102: every lassoed stroke is deleted below — each needs its copy.
  if (validStrokes.length < contentStrokes.length) return INK_NOT_COPIED_REFUSAL;

  // Dismiss lasso and save before file-level mutations.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();
  // B-105: the save may have renumbered the lassoed ink; read after it.
  const lassoed = await resolveLassoAfterSave(filePath, page, contentStrokes, validStrokes);
  if (!lassoed) return LASSO_LOST_REFUSAL; // nothing written yet
  const old = await resolveSymbolElementsOnPageChecked(filePath, page, symbolId, ['defcontent']);
  if (!old.success) return INK_KEPT_FAILURE;
  const oldContent = old.elements;

  const newEls: any[] = [];
  // A lasso dragged first: the definition is the ink where it is now.
  for (const s of movedStrokes(validStrokes, lassoed.moved)) {
    const el = await buildStroke(s, page, buildDefContentTag(symbolId), {x: 0, y: 0}, pageSize);
    if (!el) return INK_NOT_COPIED_REFUSAL; // B-102: nothing written yet
    newEls.push(el);
  }

  if (newEls.length > 0) {
    // Insert before delete (crash-safe);
    // nothing is untagged or deleted unless every copy landed (B-102).
    const isContent = (el: any) => { const t = parseTag(el?.userData); return t.kind === 'defcontent' && t.id === symbolId; };
    const [landed] = await insertCopies(filePath, page, newEls, [{matches: isContent, copies: newEls.length}]);
    if (!landed) return INK_KEPT_FAILURE;
  }

  // REQ-106/119: old definition ink that isn't kept stays on the page as
  // plain ink — only its tag goes.
  const keptOldNums = new Set(lassoed.nums);
  const discardedOldContent = oldContent.filter(t => !keptOldNums.has(t.numInPage));
  if (discardedOldContent.length > 0) {
    for (const t of discardedOldContent) t.el.userData = '';
    const retagRes: any = await PluginFileAPI.modifyElements(filePath, page, discardedOldContent.map(t => t.el));
    if (!retagRes?.success) {
      console.error(`${LOG} assignDefinitionAction: modifyElements (untag old content) failed`, retagRes);
      return 'Failed to update definition strokes.';
    }
  }

  // Their tagged copies exist now.
  if (contentStrokes.length > 0) {
    await PluginFileAPI.deleteElements(filePath, page, lassoed.nums);
  }

  await reloadNote();

  console.log(`${LOG} assignDefinitionAction: id=${symbolId} page=${page} newStrokes=${newEls.length} unassign=${newEls.length === 0}`);
  return null;
}
