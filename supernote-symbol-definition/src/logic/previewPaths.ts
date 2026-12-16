import {Image} from 'react-native';
import {PluginManager} from 'sn-plugin-lib';
import {SymbolTable} from '../model/types';
import {isRoughPreview} from '../utils/elementSerializer';

// CR-060/CR-065: a term can lose its stored preview path (a table rebuilt
// from tags carries none) while its image file is still on the tablet.
// This finds, without visiting any page, which terms can point back at
// their file and which have no image left. No table writes here — so
// symbolTable.ts can use it on a table it is about to save.

// The SDK has no file-exists call: ask the image loader instead.
function imageLoads(path: string): Promise<boolean> {
  return new Promise(resolve => {
    Image.getSize('file://' + path + '?t=' + Date.now(), () => resolve(true), () => resolve(false));
  });
}

export async function findPreviewPaths(table: SymbolTable): Promise<{
  restored: Map<string, string>;
  missing: Array<{id: string; defPage: number}>;
} | null> {
  const pluginDir = await PluginManager.getPluginDirPath();
  if (!pluginDir) return null;
  const restored = new Map<string, string>();
  const missing: Array<{id: string; defPage: number}> = [];
  for (const sym of table.symbols) {
    // The clean image's file name (capturePreviewPng).
    const candidate = sym.previewPath ?? `${pluginDir}/preview_${sym.id}.png`;
    // CR-068: a rough preview stays linked but counts as missing, so
    // Repair terms tries a clean capture (keeping it if that fails).
    if (isRoughPreview(candidate)) {
      missing.push({id: sym.id, defPage: sym.defPage});
    } else if (await imageLoads(candidate)) {
      if (sym.previewPath !== candidate) restored.set(sym.id, candidate);
    } else {
      missing.push({id: sym.id, defPage: sym.defPage});
    }
  }
  return {restored, missing};
}

// Points a just-rebuilt table's terms back at their images, in place.
// Returns how many terms are left with no image (null: unknown).
export async function relinkPreviews(table: SymbolTable): Promise<number | null> {
  const found = await findPreviewPaths(table);
  if (!found) return null;
  for (const sym of table.symbols) {
    const p = found.restored.get(sym.id);
    if (p) sym.previewPath = p;
  }
  return found.missing.length;
}
