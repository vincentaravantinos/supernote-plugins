import {PixelRatio} from 'react-native';
import {reloadNote} from './reload';
import {PluginCommAPI, PluginManager} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {PageSize} from '../model/types';
import {serializeStroke, strokesBoundingBoxEMR, emrBboxToScreenRect, getPageSizeOrDefault} from '../utils/elementSerializer';
import {resolveSymbolElementsOnPage, resolveSymbolElementsOnPageChecked} from './resolve';
import {showHighlight, cancelPending, setIdle, HighlightRect} from './pickerBridge';
import type {ScreenRect} from './resultLists';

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
async function pollForPage(targetPage: number, maxPolls = 5): Promise<boolean> {
  // [B-070] explicit timing/outcome lines for logcat.
  const startedAt = Date.now();
  for (let i = 0; i < maxPolls; i++) {
    const res: any = await getCurrentPageNumTimeout();
    if (res?.success && res.result === targetPage) {
      console.log(`${LOG} [B-070] pollForPage: succeeded at i=${i} elapsedMs=${Date.now() - startedAt} target=${targetPage}`);
      return true;
    }
  }
  console.warn(`${LOG} [B-070] pollForPage: gave up after ${maxPolls} polls elapsedMs=${Date.now() - startedAt} (target=${targetPage})`);
  return false;
}

// ---- highlight screen-rect computation (CR-018; CR-025: up to 2 rects) ------

type Rect = {left: number; top: number; width: number; height: number};

type RectResult = {status: 'found'; rect: Rect} | {status: 'missing'} | {status: 'inconclusive'};

// Overlay rect of a term's strokes of the given kinds. 'inconclusive' = the
// read failed, not "not found" (B-052).
async function computeRectForKinds(
  filePath: string,
  page: number,
  symbolId: string,
  kinds: Array<'def' | 'defm' | 'defcontent'>,
  pageSize: PageSize,
): Promise<RectResult> {
  const {success, elements: tagged} = await resolveSymbolElementsOnPageChecked(filePath, page, symbolId, kinds as any);
  if (!success) return {status: 'inconclusive'};
  if (tagged.length === 0) return {status: 'missing'};
  const serialized = await Promise.all(tagged.map(te => serializeStroke(te.el)));
  const strokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  const emrBbox = strokesBoundingBoxEMR(strokes, pageSize);
  if (!emrBbox) return {status: 'missing'};

  const PAD = 400; // EMR units
  const {left, top, right, bottom} = emrBboxToScreenRect(emrBbox, pageSize, PAD);
  return {status: 'found', rect: toOverlayRect({left, top, right, bottom})};
}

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

// The term spotlight's 400-EMR margin, in screen px (400 × 1404/11864).
const ENTRY_PAD_PX = 47;

// The ≝ is a TEXT element: its position is textBox.textRect (screen px), not
// stroke points.
async function computeMarkerRect(filePath: string, page: number, symbolId: string): Promise<Rect | null> {
  const tagged = await resolveSymbolElementsOnPage(filePath, page, symbolId, ['defmark']);
  const r = tagged[0]?.el?.textBox?.textRect;
  if (!r) return null;
  const dp = PixelRatio.get();
  return {
    left: r.left / dp,
    top: r.top / dp,
    width: (r.right - r.left) / dp,
    height: (r.bottom - r.top) / dp,
  };
}

function unionRect(a: Rect, b: Rect): Rect {
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  const right = Math.max(a.left + a.width, b.left + b.width);
  const bottom = Math.max(a.top + a.height, b.top + b.height);
  return {left, top, width: right - left, height: bottom - top};
}

type SpotlightResult = {status: 'found'; rects: Rect[]} | {status: 'missing'} | {status: 'inconclusive'};

// The term's own ink is required; its definition is optional, so a failed or
// empty read of it just means one window (REQ-108/110). Both windows include
// the ≝, tying them to the term.
async function computeSpotlightRects(
  filePath: string,
  page: number,
  symbolId: string,
): Promise<SpotlightResult> {
  const pageSize = await getPageSizeOrDefault(filePath, page);
  const nameResult = await computeRectForKinds(filePath, page, symbolId, ['def', 'defm'], pageSize);
  if (nameResult.status === 'inconclusive') {
    console.warn(`${LOG} [B-070] computeSpotlightRects: inconclusive (read failed) for ${symbolId} on page ${page}`);
    return {status: 'inconclusive'};
  }
  if (nameResult.status === 'missing') {
    console.warn(`${LOG} computeSpotlightRects: no def strokes for ${symbolId} on page ${page}`);
    return {status: 'missing'};
  }
  const markerRect = await computeMarkerRect(filePath, page, symbolId);
  const nameRectFull = markerRect ? unionRect(nameResult.rect, markerRect) : nameResult.rect;

  const contentResult = await computeRectForKinds(filePath, page, symbolId, ['defcontent'], pageSize);
  if (contentResult.status !== 'found') return {status: 'found', rects: [nameRectFull]};
  const contentRectFull = markerRect ? unionRect(contentResult.rect, markerRect) : contentResult.rect;
  return {status: 'found', rects: [nameRectFull, contentRectFull]};
}

// ---- navigate + show (CR-018: the highlight is a plugin-view overlay, never
// written to the note; the generation counter guards a race, see DECISIONS.md)

let _hlGeneration = 0;

// Navigate to defPage; returns whether it landed (B-052). Callers release
// their busy token right after: if the view is torn down while the spotlight
// shows (screen sleep, B-039), the next button press must not see "Busy".
export async function navigateToDefinition(defPage: number): Promise<boolean> {
  console.log(`${LOG} navigateToDefinition: defPage=${defPage}`);
  let landed = await pollForPage(defPage);
  if (!landed) {
    // B-060: the host sometimes doesn't follow a link it knows about, even
    // with the tap inside it (cause unknown). Jump ourselves — with our
    // view closed, as jumpToPage requires (SDK_DOC.md §6) — then reopen it
    // for the spotlight.
    console.warn(`${LOG} navigateToDefinition: link didn't navigate — jumping to page ${defPage} (B-060)`);
    try { await PluginManager.closePluginView(); } catch {}
    const res: any = await PluginCommAPI.jumpToPage(defPage);
    if (!res?.success) console.error(`${LOG} navigateToDefinition: jumpToPage(${defPage}) failed`, res);
    landed = await pollForPage(defPage, JUMP_POLLS);
    try { await PluginManager.showPluginView(); } catch {}
  }
  console.log(`${LOG} [B-070] navigateToDefinition: pollForPage returned landed=${landed}, calling reloadFile next`);
  await reloadNote();
  console.log(`${LOG} [B-070] navigateToDefinition: returning landed=${landed}`);
  return landed;
}

// Shows the spotlight and waits until it's dismissed. Closes the view only if
// nothing preempted it (B-032/B-039). For every outcome but 'shown' the
// caller cleans up:
// - 'missing': the term is confirmed not there (REQ-053/054).
// - 'inconclusive': the read failed — must not count as missing (B-052).
// - 'not-landed': the term exists, but arrival wasn't confirmed.
export async function showHighlightAndAwaitDismiss(
  filePath: string,
  defPage: number,
  symbolId: string,
  landed: boolean,
): Promise<'shown' | 'missing' | 'inconclusive' | 'not-landed'> {
  const myGen = ++_hlGeneration;
  const result = await computeSpotlightRects(filePath, defPage, symbolId);
  if (result.status === 'inconclusive') return 'inconclusive';
  if (result.status === 'missing') return 'missing';
  if (!landed) return 'not-landed';
  await showHighlight(result.rects);
  if (_hlGeneration === myGen) {
    setIdle();
    // B-063: closing while the Notes app isn't in the foreground may leave
    // the pen disabled.
    console.log(`${LOG} [B-063] showHighlightAndAwaitDismiss: closePluginView about to call`);
    try {
      await PluginManager.closePluginView();
      console.log(`${LOG} [B-063] showHighlightAndAwaitDismiss: closePluginView resolved ok`);
    } catch (e) {
      console.log(`${LOG} [B-063] showHighlightAndAwaitDismiss: closePluginView threw`, e);
    }
  }
  return 'shown';
}

// REQ-109/110: the term's own ink was tapped — no navigation. Returns false
// if there was nothing to show.
export async function showSymbolSpotlightAndAwaitDismiss(
  filePath: string,
  page: number,
  symbolId: string,
): Promise<boolean> {
  const myGen = ++_hlGeneration;
  const result = await computeSpotlightRects(filePath, page, symbolId);
  // 'missing' and 'inconclusive' need no distinction: nothing gets marked.
  if (result.status !== 'found') return false;
  await spotlightRects(result.rects, myGen, 'showSymbolSpotlightAndAwaitDismiss');
  return true;
}

// Shows the spotlight and, once dismissed, closes the view — unless a newer
// operation has taken it over since (generation guard). Shared by a tapped
// term and a picked result-list entry (CR-059).
async function spotlightRects(rects: HighlightRect[], myGen: number, caller: string): Promise<void> {
  await showHighlight(rects);
  if (_hlGeneration === myGen) {
    setIdle();
    // B-063: see showHighlightAndAwaitDismiss.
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

// REQ-280: open a result-list entry's page and spotlight that reference. No
// arrival → no spotlight.
export async function jumpAndSpotlight(page: number, r: ScreenRect): Promise<boolean> {
  const myGen = ++_hlGeneration;
  if (!(await jumpToPageAndWait(page, 'jumpAndSpotlight'))) return false;
  try { await PluginManager.showPluginView(); } catch {}
  await spotlightRects([toOverlayRect(r, ENTRY_PAD_PX)], myGen, 'jumpAndSpotlight');
  return true;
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
