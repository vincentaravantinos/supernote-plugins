import { LOG } from '../constants';

// One operation at a time: two sequences interleaving their insert/delete/
// reload calls corrupt the note.
//
// Self-healing: a crash skips the `finally` that releases the guard, and JS
// timers (the handlers' watchdogs) don't fire while the tablet is idle — so a
// guard older than STALE_MS can be taken over. A very long operation can
// exceed it (B-039): the token below then keeps the cleanups apart, but not
// the writes.
const STALE_MS = 90000;

let busySince: number | null = null;

// Identifies one acquisition (B-039). cancelPending() unblocks an orphaned
// invocation, whose cleanup may then run after a newer one took over. Callers
// keep the token and check isCurrent() before touching shared state.
let generation = 0;

export function acquireBusy(): number | false {
  if (busySince !== null) {
    if (Date.now() - busySince < STALE_MS) return false;
    console.error(`${LOG} busy guard stale (held >${STALE_MS / 1000}s) — self-healing`);
  }
  busySince = Date.now();
  return ++generation;
}

// No token: release unconditionally (cleanupOrphanedPicker). With one: a
// no-op if a newer invocation has taken over.
export function releaseBusy(token?: number): void {
  if (token === undefined || token === generation) {
    busySince = null;
  }
}

export function isBusy(): boolean {
  return busySince !== null;
}

// Gate every cleanup of shared state (setIdle, closePluginView) on this.
export function isCurrent(token: number): boolean {
  return token === generation;
}
