// B-105: the lasso's numInPage go stale at the save before the write. That
// save can commit the lasso as moved (host logs `shifted true`): the
// lassoed elements get new numbers, and the next inserts reuse the freed
// ones — a delete by the lasso's numbers then hits the new copies. So read
// the page after the save and find each lassoed element again: same
// userData, same point count, all points off by one common offset of a few
// px. One-to-one; null if any is missing (the caller writes nothing).
// Same problem in spot-links (B-007), which keeps its own copy.
// Structure check: test/structure/ink-safety.test.ts.
import {LOG} from '../constants';
import {SerializedStroke} from '../model/types';
import {serializeStroke} from '../utils/elementSerializer';
import {getElements} from './resolve';

const MAX_SHIFT_EMR = 120; // ~10 px
const POINT_SLACK_EMR = 2;

function sameShape(a: SerializedStroke, b: SerializedStroke): boolean {
  if (a.points.length !== b.points.length || a.points.length === 0) return false;
  const dx = b.points[0].x - a.points[0].x, dy = b.points[0].y - a.points[0].y;
  if (Math.abs(dx) > MAX_SHIFT_EMR || Math.abs(dy) > MAX_SHIFT_EMR) return false;
  return a.points.every((p, i) =>
    Math.abs(b.points[i].x - p.x - dx) <= POINT_SLACK_EMR && Math.abs(b.points[i].y - p.y - dy) <= POINT_SLACK_EMR);
}

// `lassoed[i]` was serialized (before the save) as `serialized[i]`.
// Returns the current numbers, in lasso order, and the post-save read for
// the caller to reuse (insertCopies' `before`).
export async function resolveLassoAfterSave(
  filePath: string,
  page: number,
  lassoed: any[],
  serialized: SerializedStroke[],
): Promise<{nums: number[]; page: any[]} | null> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return null;
  const els: any[] = res.result ?? [];
  const used = new Set<number>();
  const cache = new Map<number, SerializedStroke | null>();
  const shapeOf = async (e: any) => {
    if (!cache.has(e.numInPage)) cache.set(e.numInPage, await serializeStroke(e));
    return cache.get(e.numInPage)!;
  };
  // Old number first; then from the end of the page, where a moved
  // lasso's elements are written again.
  const byNumDesc = [...els].sort((a, b) => b.numInPage - a.numInPage);
  const nums: number[] = [];
  for (let i = 0; i < lassoed.length; i++) {
    const l = lassoed[i];
    const order = [...els.filter(e => e.numInPage === l?.numInPage), ...byNumDesc.filter(e => e.numInPage !== l?.numInPage)];
    let hit: any = null;
    for (const e of order) {
      if (used.has(e.numInPage) || e?.type !== l?.type || (e?.userData ?? '') !== (l?.userData ?? '')) continue;
      if (typeof e?.stroke?.points?.size === 'function' && await e.stroke.points.size() !== serialized[i].points.length) continue;
      const s = await shapeOf(e);
      if (s && sameShape(serialized[i], s)) { hit = e; break; }
    }
    if (!hit) {
      console.warn(`${LOG} resolveLassoAfterSave: lassoed #${l?.numInPage} not found on page=${page} after the save`);
      return null;
    }
    used.add(hit.numInPage);
    nums.push(hit.numInPage);
  }
  return {nums, page: els};
}
