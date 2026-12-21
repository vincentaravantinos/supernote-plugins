import {PluginCommAPI, PluginFileAPI} from 'sn-plugin-lib';
import {LOG} from '../constants';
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
  firstDelayMs = delayMs,
): Promise<any> {
  let res: any;
  const shown = await currentPage();
  console.log(`${LOG} B012 U start page=${page} shown=${shown}`);
  for (let i = 0; i < tries; i++) {
    if (i > 0 && !(await waitOnPage(shown, i === 1 ? firstDelayMs : delayMs))) { console.log(`${LOG} B012 U${i} page changed, give up`); return res; }
    res = await getElements(filePath, page);
    console.log(`${LOG} B012 U${i} read success=${res?.success} n=${(res?.result ?? []).length}`);
    if (res?.success && accept(res.result ?? [])) return res;
  }
  return res;
}

async function currentPage(): Promise<number> {
  const r: any = await PluginCommAPI.getCurrentPageNum();
  return r?.success ? r.result : -1;
}

// B-002: waits `ms` with an await loop of page checks, no timer — JS timers
// don't fire while the tablet is idle (SDK_DOC.md §6), so a setTimeout wait
// ends only at the next touch. False if the shown page changed meanwhile:
// no read during a page turn (B-027). Checks the page at least once, even
// for 0 ms.
async function waitOnPage(shown: number, ms: number): Promise<boolean> {
  const until = Date.now() + ms;
  do {
    if ((await currentPage()) !== shown) return false;
  } while (Date.now() < until);
  return true;
}
