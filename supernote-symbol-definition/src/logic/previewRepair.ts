import {PluginCommAPI, PluginManager} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {SymbolTable} from '../model/types';
import {captureTermPreview} from './termPreview';
import {findPreviewPaths} from './previewPaths';
import {getOrCreateTable, writeTable} from './symbolTable';
import {jumpToPageAndWait} from './highlightManager';
import {updateBusyText} from './pickerBridge';

// CR-060 / REQ-164: Repair terms gives every term its ink preview back.
// Path lost, file there → point back at it, silently (findPreviewPaths,
// shared with recovery — CR-065). File gone → capture again from the
// term's own ink, which means visiting its page (lassoElements works on
// the shown page only).

export async function repairPreviews(filePath: string, table: SymbolTable): Promise<void> {
  const found = await findPreviewPaths(table);
  if (!found) return;
  const {restored, missing: toCapture} = found;

  let startPage: number | null = null;
  if (toCapture.length > 0) {
    const cur: any = await PluginCommAPI.getCurrentPageNum();
    startPage = cur?.success ? cur.result : null;
  }
  for (let i = 0; i < toCapture.length; i++) {
    const {id, defPage} = toCapture[i];
    updateBusyText(`Restoring preview ${i + 1} of ${toCapture.length}…`);
    // Always through the jump, even onto the page already shown: it also
    // closes our view, so the lasso runs on the bare page.
    if (!(await jumpToPageAndWait(defPage, 'repairPreviews'))) {
      console.warn(`${LOG} repairPreviews: could not reach page ${defPage} for ${id}, skipping`);
      continue;
    }
    const path = await captureTermPreview(filePath, defPage, id, 'repairPreviews');
    if (path) restored.set(id, path);
    else console.warn(`${LOG} repairPreviews: no preview captured for ${id} on page ${defPage}`);
  }
  if (toCapture.length > 0) {
    if (startPage !== null) await jumpToPageAndWait(startPage, 'repairPreviews');
    try { await PluginManager.showPluginView(); } catch {}
  }

  if (restored.size === 0) return;
  // Write onto the stored table, not the caller's copy, so nothing else
  // written since is lost.
  const stored = await getOrCreateTable(filePath);
  for (const sym of stored.symbols) {
    const p = restored.get(sym.id);
    if (p) sym.previewPath = p;
  }
  await writeTable(filePath, stored);
  console.log(`${LOG} repairPreviews: restored ${restored.size} preview(s), captured ${toCapture.length} candidate(s)`);
}
