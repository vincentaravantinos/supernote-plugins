import {PluginFileAPI, PluginCommAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG} from '../constants';
import {buildDefContentTag} from '../utils/tags';
import {serializeStroke, buildStroke, getPageSizeOrDefault} from '../utils/elementSerializer';
import {getOrCreateTable} from './symbolTable';
import {resolveSymbolElementsOnPage} from './resolve';

// Assigns a definition to a term, or detaches it (empty contentStrokes,
// REQ-440). The caller (index.ts) has already filtered contentStrokes to the
// strokes that become the definition.
//
// Never modifyElements the lasso's own elements: their numInPage may not
// match getElements', so the write can hit another element and still report
// success (SDK_DOC.md). Instead insert tagged copies, then delete the
// originals (by lasso numInPage — safe for undragged ink).
export async function assignDefinitionAction(
  filePath: string,
  page: number,
  symbolId: string,
  contentStrokes: any[],
): Promise<string | null> {
  const table = await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return 'Term not found — it may have been deleted.';

  const oldContent = await resolveSymbolElementsOnPage(filePath, page, symbolId, ['defcontent']);

  const pageSize = await getPageSizeOrDefault(filePath, page);

  // Serialize before any mutations.
  const serialized = await Promise.all(contentStrokes.map(serializeStroke));
  const validStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (contentStrokes.length > 0 && validStrokes.length === 0) return 'Failed to read stroke data.';

  // Dismiss lasso and save before file-level mutations.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  const newEls: any[] = [];
  for (const s of validStrokes) {
    const el = await buildStroke(s, page, buildDefContentTag(symbolId), {x: 0, y: 0}, pageSize);
    if (el) newEls.push(el);
  }
  if (validStrokes.length > 0 && newEls.length === 0) return 'Failed to build definition strokes.';

  if (newEls.length > 0) {
    // Insert before delete (crash-safe).
    const insRes: any = await PluginFileAPI.insertElements(filePath, page, newEls);
    if (!insRes?.success) {
      console.error(`${LOG} assignDefinitionAction: insertElements failed`, insRes);
      return 'Failed to insert definition strokes.';
    }
  }

  // REQ-106/119: old definition ink that isn't kept stays on the page as
  // plain ink — only its tag goes.
  const keptOldNums = new Set(contentStrokes.map(el => el.numInPage as number));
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
    await PluginFileAPI.deleteElements(filePath, page, contentStrokes.map(el => el.numInPage as number));
  }

  await reloadNote();

  console.log(`${LOG} assignDefinitionAction: id=${symbolId} page=${page} newStrokes=${newEls.length} unassign=${newEls.length === 0}`);
  return null;
}
