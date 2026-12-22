import {PluginCommAPI, PluginManager, PluginFileAPI} from 'sn-plugin-lib';
import {BUILD_TAG, LOG, PERM_FILE_READ, TAP_BUTTON_WINDOW_MS} from './constants';
import {acquireBusy, isBusy, isCurrent, releaseBusy} from './logic/busy';
import {showBusy, setIdle, showMessage, showNotice, getPickerState, cancelPending, isAwaitingInput, updateBusyText, openChoice} from './logic/pickerBridge';
import {navigateTo, spotlightAnchor, preemptPending, jumpToPageAndWait} from './logic/highlightManager';
import {hitTest, hitTestMark, MarkHit, ensurePageLoaded, invalidatePage, invalidateAll} from './logic/tapCache';
import {ensureNotePermission, hasPermissions} from './logic/permissions';
import {classify, AnchorOp} from './logic/anchorOperations';
import {anchorIdOf, findAnchor, instanceOfSelection, instancesOnPage, isOriginalHere, isUnchanged, sameInstance, Instance} from './logic/anchors';
import {createAnchor, redefineAnchor, healMark} from './logic/anchorActions';
import {startLink, linkThere, linkStartedIn, writeLink} from './logic/linkActions';
import {getElements} from './logic/resolve';
import {MSG} from './logic/refusals';
import {beginTap, endTap, reachedSpotlight, isCurrentTap, tapBlocked, noTapRunning} from './logic/tapGuard';

// Messages use the plugin's own view, never a native dialog: a pen tap on a
// native OK button leaves ink on the page (B-026/B-036). `viewAlreadyOpen`:
// reuse the open view instead of close + reopen (B-057/B-045).
async function showResultMessage(text: string, viewAlreadyOpen = false): Promise<void> {
  const dismissed = showMessage(text);
  if (!viewAlreadyOpen) {
    try { await PluginManager.showPluginView(); } catch {}
  }
  try {
    await dismissed;
  } finally {
    try { await PluginManager.closePluginView(); } catch {}
  }
}

// REQ-620: dismisses itself; doesn't block the caller. Checks the mode is
// still 'notice' so a newer operation's view isn't closed.
function showBusyNotice(text: string, ms = 1500): void {
  showNotice(text);
  PluginManager.showPluginView().catch(() => {});
  setTimeout(() => {
    if (getPickerState().mode === 'notice') {
      setIdle();
      PluginManager.closePluginView().catch(() => {});
    }
  }, ms);
}

// B-039: a view torn down by the tablet (e.g. screen sleep) while a pop-up
// waits for a tap can never resolve — release it.
function cleanupOrphanedPicker(): void {
  if (isBusy() && isAwaitingInput()) {
    console.warn(`${LOG} orphaned pop-up detected (view torn down while awaiting input) — cleaning up`);
    cancelPending();
    releaseBusy();
  }
}

const progress = (what: string) => (p: number, total: number) => updateBusyText(`${what} (page ${p + 1} of ${total})…`); // REQ-610

// ---- motion listener (finger taps on links) ---------------------------------

let _motionPage = -1;
let _motionFile: string | null = null;
let _pageCount = -1;
let _countFile: string | null = null;
// B-091: whether the page took this touch (false while a tablet panel/menu
// is open). Asked at finger-down: by the lift the panel may have closed.
let _downOnPage: Promise<boolean> = Promise.resolve(true);
let _lastButtonPressAt = 0;
export function noteButtonPress(): void { _lastButtonPressAt = Date.now(); }

// B-091/B-092: a tap on the sidebar's plugin list reaches this listener
// too; its button press follows the lift within ~150 ms. Waits for it, with
// no timer (JS timers don't fire while the tablet is idle, SDK_DOC §6).
async function buttonPressedAfter(liftAt: number): Promise<boolean> {
  while (_lastButtonPressAt < liftAt && Date.now() - liftAt < TAP_BUTTON_WINDOW_MS) {
    await PluginCommAPI.getCurrentPageNum();
  }
  return _lastButtonPressAt >= liftAt;
}

// No getElements here — the native element list may be mid-change at DOWN.
export async function onMotionDown(): Promise<void> {
  _downOnPage = PluginCommAPI.canHandwrite().then(
    (r: any) => !(r?.success && r.result === false),
    () => true,
  );
  const [pageRes, pathRes]: any[] = await Promise.all([
    PluginCommAPI.getCurrentPageNum(),
    PluginCommAPI.getCurrentFilePath(),
  ]);
  const page: number = pageRes?.success ? pageRes.result : -1;
  const filePath: string = pathRes?.success ? pathRes.result : '';
  if (!filePath || page < 0) return;
  if (page !== _motionPage || filePath !== _motionFile) {
    if (_motionPage >= 0) invalidatePage(_motionPage);
    _motionPage = page;
    _motionFile = filePath;
  }
}

// Every finger lift. Guards ported from TermDefinition's reference tap.
export async function onMotionUp(x: number, y: number): Promise<void> {
  const liftAt = Date.now();
  if (!(await _downOnPage)) return;                         // B-091: a tablet panel/menu
  if (tapBlocked(liftAt, () => releaseBusy())) return;      // B-015: a dead tap is cleared
  if (!(await hasPermissions([PERM_FILE_READ]))) return;

  const [pageRes, pathRes]: any[] = await Promise.all([
    PluginCommAPI.getCurrentPageNum(),
    PluginCommAPI.getCurrentFilePath(),
  ]);
  const page: number = pageRes?.success ? pageRes.result : -1;
  const filePath: string = pathRes?.success ? pathRes.result : '';
  if (!filePath || page < 0) return;
  if (page !== _motionPage || filePath !== _motionFile) return;

  // B-088: a page insert/delete renumbers pages with no page change seen.
  const countRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const count: number = countRes?.success ? countRes.result : -1;
  if (count >= 0 && filePath === _countFile && count !== _pageCount) invalidateAll();
  _pageCount = count;
  _countFile = filePath;

  // B-027: getElements during a page transition crashes the host; re-check
  // right before the read.
  const recheckRes: any = await PluginCommAPI.getCurrentPageNum();
  if (!recheckRes?.success || recheckRes.result !== page) return;
  // B-064: a pop-up is waiting for its own tap.
  if (isAwaitingInput()) return;

  await ensurePageLoaded(filePath, page);
  const hit = hitTest(page, x, y);
  const markHit = hit ? null : hitTestMark(page, x, y);
  if (!hit && !markHit) return;
  if (await buttonPressedAfter(liftAt)) return;             // REQ-060

  if (markHit) {
    const gen = beginTap();
    console.log(`${LOG} onMotionUp: ⊙ of ${markHit.anchorId}`);
    showAnchor(filePath, page, markHit, gen).finally(() => endTap(gen));
    return;
  }
  if (!hit) return;

  const gen = beginTap();
  console.log(`${LOG} onMotionUp: link to ${hit.anchorId} → page ${hit.destPage}`);
  followLink(filePath, page, hit, gen).finally(() => endTap(gen));
}

// REQ-500–530.
// gen: the tap's guard generation (tapGuard); a stale flow shows nothing.
export async function followLink(filePath: string, linkPage: number, hit: {anchorId: string; destPage: number; strokeNums: number[]; destPath?: string}, gen?: number): Promise<void> {
  const token = acquireBusy();
  if (token === false) return;
  showBusy();                                               // REQ-600
  try { await PluginManager.showPluginView(); } catch {}
  let inst: Instance | null = null;
  let message: string | null = null;
  let stepAside = false;
  try {
    // The native link jumps to its stored page; we jump ourselves if it didn't.
    // B-015: a link naming another path (renamed/copied note): the tablet
    // looks it up (and for a copy asks which note) and updates the link on
    // the page shown when it's done. Any jump of ours before that crashes
    // the Note app, so we touch nothing until it has jumped, else step aside.
    const hostLookup = !!hit.destPath && hit.destPath !== filePath;
    const landed = await navigateTo(hit.destPage, hostLookup);
    stepAside = hostLookup && !landed;
    if (stepAside) console.warn(`${LOG} followLink: the tablet hasn't jumped for a link to another path — stepping aside (B-015)`);
    const found = stepAside ? null : await findAnchor(filePath, hit.anchorId, landed ? hit.destPage : -1, progress('Looking for the spot'));
    if (found?.status === 'gone') message = MSG.anchorGone;   // REQ-530
    if (found?.status === 'found') {
      inst = found.inst;
      // B-011: repairs delete then re-insert; skip them unless every
      // permission is granted (DELETE without WRITE would lose the element).
      const canRepair = (found.heal || inst.page !== hit.destPage) && (await hasPermissions());
      if (canRepair && found.heal) await healMark(filePath, inst);
      // Moved: point this link at the anchor's page now (TermDefinition CR-062).
      if (canRepair && inst.page !== hit.destPage) await writeLink(filePath, linkPage, hit.strokeNums, hit.anchorId, inst.page);
      const cur: any = await PluginCommAPI.getCurrentPageNum();
      if (!(cur?.success && cur.result === inst.page)) {
        if (!(await jumpToPageAndWait(inst.page, 'followLink'))) inst = null;
        try { await PluginManager.showPluginView(); } catch {}
      }
    }
  } catch (e) {
    console.error(`${LOG} followLink error`, e);
  } finally {
    // Released before the spotlight wait: a view torn down during it must
    // not leave "Busy" behind (B-039).
    releaseBusy(token);
  }
  if (gen !== undefined && !isCurrentTap(gen)) {           // B-015: dead tap woke up
    if (noTapRunning()) { setIdle(); try { await PluginManager.closePluginView(); } catch {} }
    return;
  }
  if (stepAside) { setIdle(); try { await PluginManager.closePluginView(); } catch {} return; }
  if (gen !== undefined) reachedSpotlight(gen);
  if (message) { await showResultMessage(message, true); return; }
  if (inst && (await spotlightAnchor(filePath, inst))) return; // REQ-510/520
  setIdle();
  try { await PluginManager.closePluginView(); } catch {}
}

// A tapped ⊙: spotlight its own anchor on this page (REQ-510/520).
export async function showAnchor(filePath: string, page: number, hit: MarkHit, gen?: number): Promise<void> {
  const token = acquireBusy();
  if (token === false) return;
  let inst: Instance | null = null;
  try {
    const res: any = await getElements(filePath, page);
    if (res?.success) {
      const insts = await instancesOnPage(filePath, page, res.result ?? [], hit.anchorId);
      inst = insts.find(i => i.mark?.numInPage === hit.markNum) ?? null;
    }
  } catch (e) {
    console.error(`${LOG} showAnchor error`, e);
  } finally {
    releaseBusy(token);
  }
  if (!inst) return;
  if (gen !== undefined && !isCurrentTap(gen)) return;    // B-015: dead tap woke up
  if (gen !== undefined) reachedSpotlight(gen);
  try { await PluginManager.showPluginView(); } catch {}
  if (await spotlightAnchor(filePath, inst)) return;
  setIdle();
  try { await PluginManager.closePluginView(); } catch {}
}

// ---- the Anchor button --------------------------------------------------------

interface ViewState { shown: boolean }
async function ensureView(v: ViewState): Promise<void> {
  if (v.shown) return;
  try { await PluginManager.showPluginView(); v.shown = true; } catch {}
}

// The selected anchor instance on this page, and whether it's the original.
async function selectedInstance(filePath: string, page: number, selection: any[]): Promise<{inst: Instance; original: boolean} | null> {
  const id = selection.map(anchorIdOf).find(Boolean);
  if (!id) return null;
  const res: any = await getElements(filePath, page);
  if (!res?.success) return null;
  const inst = instanceOfSelection(await instancesOnPage(filePath, page, res.result ?? [], id), selection);
  if (!inst) return null;
  if (isOriginalHere(inst)) return {inst, original: true};
  const found = await findAnchor(filePath, id, -1, progress('Checking the spot'));
  const original = found.status === 'found' && sameInstance(found.inst, inst);
  return {inst, original};
}

// REQ-100: the lassoed spot as it is (or only its ⊙)? A failed read says no,
// so Redefine is offered as before rather than a wrong "nothing to do".
async function selectionUnchanged(filePath: string, page: number, selection: any[]): Promise<boolean> {
  const id = selection.map(anchorIdOf).find(Boolean);
  if (!id) return false;
  const res: any = await getElements(filePath, page);
  if (!res?.success) return false;
  const inst = instanceOfSelection(await instancesOnPage(filePath, page, res.result ?? [], id), selection);
  return !!inst && isUnchanged(inst, selection);
}

// REQ-010–140: one button; the selection decides which operations apply.
// The message is shown after the cleanup, whichever way the body exits —
// so keep it out of the try: a `return` there would skip it (B-003).
export async function handleAnchorButton(): Promise<void> {
  noteButtonPress();
  cleanupOrphanedPicker();
  preemptPending();
  const token = acquireBusy();
  if (token === false) { showBusyNotice(MSG.busy); return; }   // REQ-620
  const watchdog = setTimeout(() => releaseBusy(token), 60_000);
  const view: ViewState = {shown: false};
  let resultMessage: string | null = null;
  try {
    resultMessage = await anchorButtonBody(view);
  } catch (e) {
    console.error(`${LOG} handleAnchorButton error`, e);
    resultMessage = MSG.failed;
  } finally {
    clearTimeout(watchdog);
    try { await PluginCommAPI.setLassoBoxState(2); } catch {}
    if (isCurrent(token)) {
      releaseBusy(token);
      setIdle();
      if (view.shown && !resultMessage) { try { await PluginManager.closePluginView(); } catch {} }
    }
  }
  if (resultMessage) await showResultMessage(resultMessage, view.shown);
}

// The message to show, or null for none (permission cancelled: REQ-810).
async function anchorButtonBody(view: ViewState): Promise<string | null> {
  if (!(await ensureNotePermission())) return null;            // REQ-800/810
  const [pathRes, pageRes]: any[] = await Promise.all([PluginCommAPI.getCurrentFilePath(), PluginCommAPI.getCurrentPageNum()]);
  if (!pathRes?.success || !pageRes?.success) return MSG.failed;
  const filePath: string = pathRes.result;
  const page: number = pageRes.result;
  const selRes: any = await PluginCommAPI.getLassoElements();
  const selection: any[] = selRes?.success ? (selRes.result ?? []) : [];
  console.log(`${LOG} Anchor page=${page} elements=${selection.length} build=${BUILD_TAG}`);

  const c = classify(selection, linkStartedIn(filePath), await selectionUnchanged(filePath, page, selection));
  if (c.kind === 'refusal') return c.message;
  let op: AnchorOp | null = c.ops[0].op;
  if (c.ops.length > 1) {                                      // REQ-020–050
    await ensureView(view);
    op = await openChoice(c.ops);
    if (!op) return null;
  }
  showBusy();
  await ensureView(view);
  return runOp(op, filePath, page, selection);
}

async function runOp(op: AnchorOp, filePath: string, page: number, selection: any[]): Promise<string | null> {
  if (op === 'create') return (await createAnchor(filePath, page, selection)).message;
  if (op === 'link') return startLink(filePath, page, selection);
  const sel = await selectedInstance(filePath, page, selection);
  if (!sel) return MSG.failed;
  if (op === 'redefine') return (await redefineAnchor(filePath, page, selection, sel.inst, sel.original)).message;
  // linkThere: a pasted copy first becomes an anchor of its own (REQ-550).
  let anchorId = sel.inst.id;
  if (!sel.original) {
    const r = await redefineAnchor(filePath, page, sel.inst.content, sel.inst, false);
    if (r.message) return r.message;
    anchorId = r.id;
  }
  return linkThere(filePath, anchorId, page);
}
