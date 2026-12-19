// B-102: the one place that writes tagged copies meant to replace the
// user's ink (define, redefine, assign definition). An insert's reported
// success doesn't prove the copies landed (SDK_DOC.md: reported success ≠
// written), and deleting the originals after a silent drop loses the
// user's handwriting. So: count each group's tagged elements before the
// insert, insert, then re-read until each group has gained its copies.
// Callers delete originals only for groups that landed.
//  - no re-insert on a short read (SDK_DOC: never re-insert because a
//    re-read looked stale) — the caller keeps the originals instead;
//  - saves stay with the caller (save before the write, B-079).
// Structure check: test/structure/ink-safety.test.ts.
import {PluginFileAPI} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {getElements, getElementsUntil} from './resolve';

export interface CopyGroup {
  matches: (el: any) => boolean; // an element of this group (old or new)
  copies: number;                // how many of the inserted elements belong to it
}

// Returns, per group, whether its copies are on the page. `before` = the
// page as already read by the caller just before (saves a read).
export async function insertCopies(
  filePath: string,
  page: number,
  els: any[],
  groups: CopyGroup[],
  before?: any[],
): Promise<boolean[]> {
  const none = groups.map(() => false);
  let pageBefore = before;
  if (!pageBefore) {
    const res: any = await getElements(filePath, page);
    if (!res?.success) {
      console.error(`${LOG} insertCopies: could not read page=${page} — nothing written`, res);
      return none;
    }
    pageBefore = res.result ?? [];
  }
  const want = groups.map(g => pageBefore!.filter(g.matches).length + g.copies);

  const insRes: any = await PluginFileAPI.insertElements(filePath, page, els);
  if (!insRes?.success) {
    console.error(`${LOG} insertCopies: insertElements failed page=${page}`, insRes);
    return none;
  }

  const landed = (all: any[]) => groups.map((g, i) => all.filter(g.matches).length >= want[i]);
  const res: any = await getElementsUntil(filePath, page, all => landed(all).every(Boolean));
  if (!res?.success) {
    console.error(`${LOG} insertCopies: could not read page=${page} back — keeping the originals`, res);
    return none;
  }
  const ok = landed(res.result ?? []);
  if (!ok.every(Boolean)) {
    console.error(`${LOG} insertCopies: copies missing page=${page} groups=${ok.map((x, i) => x ? '' : i).filter(String).join(',')} — keeping the originals`);
  }
  return ok;
}
