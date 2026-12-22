import {PixelRatio} from 'react-native';
import {reloadNote} from './reload';
import {PluginCommAPI, PluginManager} from 'sn-plugin-lib';
import {LOG, HOST_LOOKUP_MS} from '../constants';
import {contentScreenRect, getPageSizeOrDefault} from '../utils/elementSerializer';
import {showHighlight, cancelPending, setIdle, HighlightRect} from './pickerBridge';
import type {Instance} from './anchors';

// ---- tight poll (no setTimeout) -------------------------------------------

// B-071: getCurrentPageNum() can hang forever, which left _highlightInFlight
// set and every later tap ignored.
function getCurrentPageNumTimeout(): Promise<any> {
  return Promise.race([
    PluginCommAPI.getCurrentPageNum(),
    new Promise<{success: false}>(resolve => setTimeout(() => resolve({success: false}), 10000)),
  ]);
}

// After our own jumpToPage the page lands later than after a link tap
// (CR-059) — check for up to ~2 s.
const JUMP_POLLS = 300;

// Returns whether the page arrived (B-052). 5 checks suffice for a link tap:
// it has landed by the first one or never does (B-070). No timer between
// checks — JS timers don't fire while the tablet is idle (SDK_DOC.md §6);
// each check is ~8 ms of IPC.
// With maxMs, polls until that much time has passed instead (B-015).
async function pollForPage(targetPage: number, maxPolls = 5, maxMs = 0): Promise<boolean> {
  // [B-070] explicit timing/outcome lines for logcat.
  const startedAt = Date.now();
  for (let i = 0; maxMs ? Date.now() - startedAt < maxMs : i < maxPolls; i++) {
    const res: any = await getCurrentPageNumTimeout();
    if (res?.success && res.result === targetPage) {
      console.log(`${LOG} [B-070] pollForPage: succeeded at i=${i} elapsedMs=${Date.now() - startedAt} target=${targetPage}`);
      return true;
    }
  }
  console.warn(`${LOG} [B-070] pollForPage: gave up after ${maxPolls} polls elapsedMs=${Date.now() - startedAt} (target=${targetPage})`);
  return false;
}

// ---- spotlight rects --------------------------------------------------------

// Screen px → overlay units: a React Native View is laid out in
// density-independent pixels (PixelRatio.get(), ~1.41), not page px.
export function toOverlayRect(px: {left: number; top: number; right: number; bottom: number}, padPx = 0): HighlightRect {
  const dp = PixelRatio.get();
  return {
    left: (px.left - padPx) / dp,
    top: (px.top - padPx) / dp,
    width: (px.right - px.left + 2 * padPx) / dp,
    height: (px.bottom - px.top + 2 * padPx) / dp,
  };
}

// REQ-510: one window over the anchor's current ink and its ⊙ (a TEXT
// element: its position is textBox.textRect, screen px).
async function anchorRect(filePath: string, inst: Instance): Promise<HighlightRect | null> {
  const pageSize = await getPageSizeOrDefault(filePath, inst.page);
  const ink = await contentScreenRect(inst.content, pageSize, 400); // 400 EMR margin
  if (!ink) return null;
  const m = inst.mark?.textBox?.textRect;
  const box = m ? {left: Math.min(ink.left, m.left), top: Math.min(ink.top, m.top), right: Math.max(ink.right, m.right), bottom: Math.max(ink.bottom, m.bottom)} : ink;
  return toOverlayRect(box);
}

// ---- navigate + show (CR-018: the highlight is a plugin-view overlay, never
// written to the note; the generation counter guards a race, see DECISIONS.md)

let _hlGeneration = 0;

// Navigate to defPage; returns whether it landed (B-052). Callers release
// their busy token right after: if the view is torn down while the spotlight
// shows (screen sleep, B-039), the next button press must not see "Busy".
// hostLookup: the link names another path (renamed note) — the tablet looks
// it up before jumping; jumping ourselves meanwhile crashes the Note app
// (B-015), so only wait.
let hostLookupMs = HOST_LOOKUP_MS;
export function setHostLookupMs(ms: number): void { hostLookupMs = ms; } // tests only

export async function navigateTo(defPage: number, hostLookup = false): Promise<boolean> {
  console.log(`${LOG} navigateTo: page=${defPage} hostLookup=${hostLookup}`);
  let landed = await pollForPage(defPage, 5, hostLookup ? hostLookupMs : 0);
  if (!landed && !hostLookup) {
    // B-060: the host sometimes doesn't follow a link it knows about, even
    // with the tap inside it (cause unknown). Jump ourselves — with our
    // view closed, as jumpToPage requires (SDK_DOC.md §6) — then reopen it
    // for the spotlight.
    console.warn(`${LOG} navigateTo: link didn't navigate — jumping to page ${defPage} (B-060)`);
    try { await PluginManager.closePluginView(); } catch {}
    const res: any = await PluginCommAPI.jumpToPage(defPage);
    if (!res?.success) console.error(`${LOG} navigateTo: jumpToPage(${defPage}) failed`, res);
    landed = await pollForPage(defPage, JUMP_POLLS);
    try { await PluginManager.showPluginView(); } catch {}
  }
  // Still looking up, or asking which note: a reload is unsafe too (B-015).
  if (hostLookup && !landed) return false;
  console.log(`${LOG} [B-070] navigateTo: pollForPage returned landed=${landed}, calling reloadFile next`);
  await reloadNote();
  console.log(`${LOG} [B-070] navigateTo: returning landed=${landed}`);
  return landed;
}

// Shows the anchor's spotlight and waits until it's dismissed. False if
// there was nothing to show (caller cleans up).
export async function spotlightAnchor(filePath: string, inst: Instance): Promise<boolean> {
  const myGen = ++_hlGeneration;
  const rect = await anchorRect(filePath, inst);
  if (!rect) return false;
  await spotlightRects([rect], myGen, 'spotlightAnchor');
  return true;
}

// Shows the spotlight and, once dismissed, closes the view — unless a newer
// operation has taken it over since (generation guard). Shared by every
// spotlight: a tapped reference, a tapped term, a picked result-list entry.
async function spotlightRects(rects: HighlightRect[], myGen: number, caller: string): Promise<void> {
  await showHighlight(rects);
  if (_hlGeneration === myGen) {
    setIdle();
    // B-063: closing while the Notes app isn't in the foreground may leave
    // the pen disabled.
    console.log(`${LOG} [B-063] ${caller}: closePluginView about to call`);
    try {
      await PluginManager.closePluginView();
      console.log(`${LOG} [B-063] ${caller}: closePluginView resolved ok`);
    } catch (e) {
      console.log(`${LOG} [B-063] ${caller}: closePluginView threw`, e);
    }
  }
}

// Our own jump: the view must be closed first (SDK_DOC.md §6), and is left
// closed. Returns whether the page landed.
export async function jumpToPageAndWait(page: number, callerLabel: string): Promise<boolean> {
  try { await PluginManager.closePluginView(); } catch {}
  const res: any = await PluginCommAPI.jumpToPage(page);
  if (!res?.success) console.error(`${LOG} ${callerLabel}: jumpToPage(${page}) failed`, res);
  return pollForPage(page, JUMP_POLLS);
}

// Called first by every button handler: cancels whatever pop-up is pending.
// Happens when (1) the tablet tore down the view without telling us (screen
// sleep, B-039), or (2) one tap reached both the button and the motion
// listener, whose reaction is already starting (B-064). A showing overlay
// itself blocks the buttons (REQ-034). The generation bump keeps a cancelled
// spotlight's cleanup from closing the new operation's view.
export function preemptPending(): void {
  _hlGeneration++;
  cancelPending();
}
