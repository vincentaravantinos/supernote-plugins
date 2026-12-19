import {PluginFileAPI} from 'sn-plugin-lib';
// PluginFileAPI.getElements takes (page, notePath) — reversed vs. every other
// file API (SDK_DOC.md).
export function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

// Read a page until `accept(elements)` holds, up to `tries` reads
// `delayMs` apart; returns the last read. B-084: a read right after a
// write + reload can report success with an empty page while the host is
// still reloading it — use this wherever just-written elements must be
// found again. Never for reads where "not there" is a valid answer.
export async function getElementsUntil(
  filePath: string,
  page: number,
  accept: (elements: any[]) => boolean,
  tries = 6,
  delayMs = 300,
): Promise<any> {
  let res: any;
  for (let i = 0; i < tries; i++) {
    if (i > 0) await new Promise(r => setTimeout(r, delayMs));
    res = await getElements(filePath, page);
    if (res?.success && accept(res.result ?? [])) return res;
  }
  return res;
}
