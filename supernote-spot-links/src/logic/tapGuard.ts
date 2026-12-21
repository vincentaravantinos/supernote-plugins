// One link/⊙ tap at a time. B-015: a flow can die under us (the Note app
// crashed mid-tap; its SDK calls never answer), so a tap still short of its
// spotlight after TAP_STALE_MS no longer blocks the next one, and the dead
// flow, if it ever wakes, is stale: no spotlight, no clearing the new tap.
// A spotlight that shows waits for the user's dismiss: never timed out.
import {LOG, TAP_STALE_MS} from '../constants';

let _gen = 0;
let _active = 0;          // generation of the running tap, 0 = none
let _startedAt = 0;
let _spotlit = false;

export function beginTap(now = Date.now()): number {
  _active = ++_gen;
  _startedAt = now;
  _spotlit = false;
  return _active;
}

export function reachedSpotlight(gen: number): void { if (gen === _active) _spotlit = true; }
export function isCurrentTap(gen: number): boolean { return gen === _active; }
export function noTapRunning(): boolean { return !_active; }
export function endTap(gen: number): void { if (gen === _active) _active = 0; }

// Whether a running tap blocks a new one; clears a dead one (onStale then
// releases what it held).
export function tapBlocked(now = Date.now(), onStale?: () => void): boolean {
  if (!_active) return false;
  if (_spotlit || now - _startedAt <= TAP_STALE_MS) return true;
  console.warn(`${LOG} tapGuard: tap ${_active} stuck ${now - _startedAt} ms before its spotlight — clearing it (B-015)`);
  _active = 0;
  onStale?.();
  return false;
}
