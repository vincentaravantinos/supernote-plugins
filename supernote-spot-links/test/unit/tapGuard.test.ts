// B-015: a tap flow that died (Note app crashed under it) must not block
// every later tap.
import {beginTap, endTap, reachedSpotlight, isCurrentTap, tapBlocked} from '../../src/logic/tapGuard';
import {TAP_STALE_MS} from '../../src/constants';

test('a running tap blocks the next one; a finished one doesn\'t', () => {
  const g = beginTap(1000);
  expect(tapBlocked(1500)).toBe(true);
  endTap(g);
  expect(tapBlocked(1500)).toBe(false);
});

test('a tap stuck before its spotlight is cleared after TAP_STALE_MS; it is then stale', () => {
  const g = beginTap(1000);
  expect(tapBlocked(1000 + TAP_STALE_MS - 1)).toBe(true);
  expect(tapBlocked(1000 + TAP_STALE_MS + 1)).toBe(false);
  expect(isCurrentTap(g)).toBe(false);
  const g2 = beginTap(1000 + TAP_STALE_MS + 2);
  endTap(g); // the dead flow waking up doesn't end the new one
  expect(tapBlocked(1000 + TAP_STALE_MS + 3)).toBe(true);
  endTap(g2);
});

test('a tap showing its spotlight is never timed out', () => {
  const g = beginTap(1000);
  reachedSpotlight(g);
  expect(tapBlocked(1000 + 10 * TAP_STALE_MS)).toBe(true);
  endTap(g);
});
