// B-105: the lasso's numInPage and positions go stale. The save before a
// write can commit the lasso as moved (host logs `shifted true`), and a
// lasso dragged before pressing the button reports where the ink was, not
// where it is (SDK_DOC.md: read-back is a snapshot). The moved ink gets new
// numbers and the next inserts reuse the freed ones — a delete by the
// lasso's numbers then hits the new copies. So read the page after the
// save and find the lassoed ink again: each element with the same userData
// and the same shape, all of them moved by one common offset (0 if not
// moved). One-to-one; null if not all are found (the caller writes
// nothing). The caller copies the ink where it is now (`moved`).
// Same problem in spot-links (B-007), which keeps its own copy.
// Structure check: test/structure/ink-safety.test.ts.
import {LOG} from '../constants';
import {SerializedStroke} from '../model/types';
import {serializeStroke} from '../utils/elementSerializer';
import {getElements} from './resolve';

const POINT_SLACK_EMR = 2;

type Offset = {x: number; y: number};

function sameShapeAt(a: SerializedStroke, b: SerializedStroke, d: Offset): boolean {
  if (a.points.length !== b.points.length || a.points.length === 0) return false;
  return a.points.every((p, i) =>
    Math.abs(b.points[i].x - p.x - d.x) <= POINT_SLACK_EMR && Math.abs(b.points[i].y - p.y - d.y) <= POINT_SLACK_EMR);
}

export interface LassoAfterSave {
  nums: number[];        // current numbers, in lasso order
  moved: Offset;         // how far the ink moved, in its own EMR units
  page: any[];           // the post-save read
}

// `lassoed[i]` was serialized (before the save) as `serialized[i]`.
export async function resolveLassoAfterSave(
  filePath: string,
  page: number,
  lassoed: any[],
  serialized: SerializedStroke[],
): Promise<LassoAfterSave | null> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return null;
  const els: any[] = res.result ?? [];
  if (lassoed.length === 0) return {nums: [], moved: {x: 0, y: 0}, page: els};

  const shapes = new Map<number, SerializedStroke | null>();
  const shapeOf = async (e: any) => {
    if (!shapes.has(e.numInPage)) shapes.set(e.numInPage, await serializeStroke(e));
    return shapes.get(e.numInPage)!;
  };
  const sizes = new Map<number, number>();
  const sizeOf = async (e: any) => {
    if (!sizes.has(e.numInPage)) {
      const acc = e?.stroke?.points;
      sizes.set(e.numInPage, typeof acc?.size === 'function' ? await acc.size() : -1);
    }
    return sizes.get(e.numInPage)!;
  };
  const sameKind = (l: any, e: any) => e?.type === l?.type && (e?.userData ?? '') === (l?.userData ?? '');

  // Map every lassoed element at offset d; null if one is missing.
  const mapAt = async (d: Offset): Promise<number[] | null> => {
    const used = new Set<number>();
    const nums: number[] = [];
    for (let i = 0; i < lassoed.length; i++) {
      const l = lassoed[i];
      // Old number first (unmoved ink keeps it).
      const order = [...els.filter(e => e.numInPage === l?.numInPage), ...els.filter(e => e.numInPage !== l?.numInPage)];
      let hit: any = null;
      for (const e of order) {
        if (used.has(e.numInPage) || !sameKind(l, e)) continue;
        if (await sizeOf(e) !== serialized[i].points.length) continue;
        const s = await shapeOf(e);
        if (s && sameShapeAt(serialized[i], s, d)) { hit = e; break; }
      }
      if (!hit) return null;
      used.add(hit.numInPage);
      nums.push(hit.numInPage);
    }
    return nums;
  };

  const none = {x: 0, y: 0};
  const still = await mapAt(none);
  if (still) return {nums: still, moved: none, page: els};

  // Moved: each element shaped like the first lassoed one proposes an
  // offset; take the one every lassoed element agrees on.
  // Moved ink is written again at the end of the page: look there first.
  const first = serialized[0];
  for (const e of [...els].sort((a, b) => b.numInPage - a.numInPage)) {
    if (!sameKind(lassoed[0], e) || await sizeOf(e) !== first.points.length) continue;
    const s = await shapeOf(e);
    if (!s || s.points.length === 0) continue;
    const d = {x: s.points[0].x - first.points[0].x, y: s.points[0].y - first.points[0].y};
    if (!sameShapeAt(first, s, d)) continue;
    const nums = await mapAt(d);
    if (nums) {
      console.log(`${LOG} resolveLassoAfterSave: lassoed ink moved by (${d.x},${d.y}) EMR on page=${page}`);
      return {nums, moved: d, page: els};
    }
  }
  console.warn(`${LOG} resolveLassoAfterSave: lassoed ink not found on page=${page} after the save`);
  return null;
}

// The serialized ink, moved where it is now.
export function movedStrokes(strokes: SerializedStroke[], d: Offset): SerializedStroke[] {
  if (d.x === 0 && d.y === 0) return strokes;
  return strokes.map(s => ({...s, points: s.points.map(p => ({x: p.x + d.x, y: p.y + d.y}))}));
}
