import {PluginCommAPI, PluginManager, PluginFileAPI, PointUtils} from 'sn-plugin-lib';
import {
  BUILD_TAG, LOG, ELEMENT_TYPES, PERM_FILE_READ, TAP_BUTTON_WINDOW_MS,
} from './constants';
import {acquireBusy, isBusy, isCurrent, releaseBusy} from './logic/busy';
import {parseTag} from './utils/tags';
import {defineAction} from './logic/defineAction';
import {insertReferenceAction} from './logic/useSymbolAction';
import {renameAction, rebuildReferences} from './logic/renameAction';
import {assignDefinitionAction} from './logic/assignDefinitionAction';
import {ensureHealthy, resolveMovedDefinition, liveSymbolIds} from './logic/symbolTable';
import {getElements} from './logic/resolve';
import {openResults, openChoice, openPicker, showBusy, setIdle, showMessage, showConfirm, showNotice, getPickerState, cancelPending, isAwaitingInput, updateBusyText} from './logic/pickerBridge';
import {navigateToDefinition, showHighlightAndAwaitDismiss, showSymbolSpotlightAndAwaitDismiss, preemptPending, jumpAndSpotlight} from './logic/highlightManager';
import {repairPreviews} from './logic/previewRepair';
import {hitTest, hitTestOrphan, hitTestDef, ensurePageLoaded, invalidatePage, invalidateAllLoadedPages} from './logic/refRectCache';
import {markOrphanInstance} from './logic/orphanWarning';
import {ResultList, cachedOrphans, cachedUsages, gatherOrphans, gatherUsages} from './logic/resultLists';
import {recoverOrphanAction} from './logic/recoverOrphanAction';
import {ensureNotePermission, hasPermissions} from './logic/permissions';
import {duplicateCopiesRefusal} from './logic/refusals';
import {classify, findDefSymbolIds, findRefSymbolIds, TermOp} from './logic/termOperations';
import {linkReferences, unlinkedReferences} from './logic/refLinks';
import {isInsidePage} from './utils/placement';
import {serializeStroke, strokesBoundingBoxEMR, getPageSizeOrDefault} from './utils/elementSerializer';

// Result/info messages use the plugin's own view, never a native dialog: a
// pen tap on a native OK button leaves ink on the page (B-026/B-036).
// State is set before showPluginView(), which doesn't guarantee a repaint
// (SDK_DOC.md §7).
//
// `viewAlreadyOpen`: reuse the open view instead of close + reopen. Those
// overlap natively even after both calls resolve, and can leave an
// unrendered view with nothing to tap and the pen disabled (B-057/B-045).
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

// CR-021: a notice that dismisses itself; doesn't block the caller. Checks
// the mode is still 'notice' so a newer operation's view isn't closed.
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
// waits for a tap can never resolve — release it. Anything else may still be
// running, so it's left to acquireBusy().
function cleanupOrphanedPicker(): void {
  if (isBusy() && isAwaitingInput()) {
    console.warn(`${LOG} orphaned picker/message detected (view torn down while awaiting input) — cleaning up`);
    cancelPending();
    releaseBusy();
  }
}

// ---- motion listener --------------------------------------------------------

let _motionPage = -1;
let _motionFile: string | null = null;
let _pageCount = -1;            // B-088
let _countFile: string | null = null;
let _highlightInFlight = false;
// B-091: whether the page took this touch. The listener also gets taps the
// tablet's own panels/menus handle; canHandwrite() is false while one is
// open. Asked at finger-down: by the lift the panel may have closed. A
// failed call counts as "page".
let _downOnPage: Promise<boolean> = Promise.resolve(true);

// B-091: when one of our buttons was last pressed. canHandwrite() doesn't
// follow the plugin list, so a tap there is caught by its button press
// arriving right after the lift (see onMotionUp).
let _lastButtonPressAt = 0;
export function noteButtonPress(): void {
  _lastButtonPressAt = Date.now();
}

// Waits up to TAP_BUTTON_WINDOW_MS after the lift for a button press.
// Only once the tap has hit something (B-092): the tablet follows a
// tapped link ~240 ms after the lift, so the page must be read first.
// No timer between checks: JS timers don't fire while the tablet is idle
// (SDK_DOC.md) — same loop as pollForPage; each check is ~8 ms of IPC.
async function buttonPressedAfter(liftAt: number): Promise<boolean> {
  while (_lastButtonPressAt < liftAt && Date.now() - liftAt < TAP_BUTTON_WINDOW_MS) {
    await PluginCommAPI.getCurrentPageNum();
  }
  return _lastButtonPressAt >= liftAt;
}

// Records the page/file at finger-down time. No getElements calls here —
// the native element list may be mid-modification while action=0 fires.
export async function onMotionDown(): Promise<void> {
  _downOnPage = PluginCommAPI.canHandwrite().then(
    (r: any) => !(r?.success && r.result === false),
    () => true,
  );
  const [pageRes, pathRes]: any[] = await Promise.all([
    PluginCommAPI.getCurrentPageNum(),
    PluginCommAPI.getCurrentFilePath(),
  ]);
  const page: number     = pageRes?.success ? pageRes.result : -1;
  const filePath: string = pathRes?.success ? pathRes.result : '';
  if (!filePath || page < 0) return;

  if (page !== _motionPage || filePath !== _motionFile) {
    if (_motionPage >= 0) invalidatePage(_motionPage);
    _motionPage = page;
    _motionFile = filePath;
  }
}

// REQ-035: doesn't suggest tapping again — confirmed not to help (B-070).
const NOT_LANDED_MESSAGE = "Couldn't confirm arrival — try Repair Terms, or deactivate and reactivate the plugin.";

// Called from index.js for every finger ACTION_UP: the gesture is complete,
// so the native element list is stable. A page change since finger-down
// means it was a navigation gesture — skip.
export async function onMotionUp(x: number, y: number): Promise<void> {
  const liftAt = Date.now();
  if (_highlightInFlight) {
    console.log(`${LOG} [B-070] onMotionUp: _highlightInFlight guard bailed`);
    return;
  }
  if (!(await _downOnPage)) {
    console.log(`${LOG} onMotionUp: tap on the tablet's own panel/menu — ignored (B-091)`);
    return;
  }
  // Kept well ahead of the B-027 page recheck below, which must stay
  // immediately before ensurePageLoaded's getElements.
  if (!(await hasPermissions([PERM_FILE_READ]))) return;

  const [pageRes, pathRes]: any[] = await Promise.all([
    PluginCommAPI.getCurrentPageNum(),
    PluginCommAPI.getCurrentFilePath(),
  ]);
  const page: number     = pageRes?.success ? pageRes.result : -1;
  const filePath: string = pathRes?.success ? pathRes.result : '';
  if (!filePath || page < 0) {
    console.log(`${LOG} [B-070] onMotionUp: getCurrentPageNum/getCurrentFilePath guard bailed page=${page} filePath=${filePath}`);
    return;
  }

  if (page !== _motionPage || filePath !== _motionFile) {
    console.log(`${LOG} [B-044] onMotionUp: page/file guard bailed page=${page} _motionPage=${_motionPage} fileMatch=${filePath === _motionFile}`);
    return;
  }

  // B-088: a page insert/delete renumbers the pages after it, with no page
  // change seen — a changed page count clears every cached tap area. Must
  // stay after the permission check.
  const countRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const count: number = countRes?.success ? countRes.result : -1;
  if (count >= 0 && filePath === _countFile && count !== _pageCount) {
    console.log(`${LOG} onMotionUp: page count ${_pageCount}→${count} — tap areas cleared (B-088)`);
    invalidateAllLoadedPages();
  }
  _pageCount = count;
  _countFile = filePath;

  // B-027: getElements during a native page transition crashes the host
  // (B-007/B-008), and a plain tap can start one after the check above.
  // Re-checking right before the read narrows that race; it can't close it.
  const recheckRes: any = await PluginCommAPI.getCurrentPageNum();
  if (!recheckRes?.success || recheckRes.result !== page) {
    console.log(`${LOG} [B-027] onMotionUp: page changed between checks (was ${page}, now ${recheckRes?.result}) — bailing before ensurePageLoaded`);
    return;
  }

  // B-064: a pop-up is waiting for its own tap (isBusy() is false then: the
  // guard is released while waiting). Reacting here would replace its view
  // and desync React Native's touch handling.
  if (isAwaitingInput()) {
    console.log(`${LOG} [B-070] onMotionUp: isAwaitingInput guard bailed`);
    return;
  }

  await ensurePageLoaded(filePath, page);

  const hit = hitTest(page, x, y);
  console.log(`${LOG} [B-071] onMotionUp: hitTest ${hit ? `matched ref=${hit.refId} sym=${hit.symbolId}` : 'missed'}`);
  // CR-019: only the tapped reference is marked. Skipped while busy: taps on
  // the plugin's own pop-ups reach this listener too and can overlap a
  // cached area underneath, racing a running operation's writes.
  const orphanHit = !hit && !isBusy() && hitTestOrphan(page, x, y);
  if (!hit) console.log(`${LOG} [B-071] onMotionUp: hitTestOrphan ${orphanHit ? `matched ref=${orphanHit.refId} sym=${orphanHit.symbolId}` : 'missed'} isBusy=${isBusy()}`);
  // REQ-109/110: the term's own ink — spotlight only, already on the page.
  const defHit = !hit && !orphanHit && !isBusy() && hitTestDef(page, x, y);
  if (!hit && !orphanHit && !defHit) return;

  // B-091/B-092: a hit may still be a Terms / Term Operations press on
  // the sidebar's plugin list over the page — wait for it, after the
  // reads above.
  if (await buttonPressedAfter(liftAt)) {
    console.log(`${LOG} onMotionUp: tap was a button press — ignored (B-091)`);
    return;
  }

  if (!hit) {
    if (orphanHit) {
      // REQ-055: a term already dropped from the table never matches hitTest
      // again, so this branch shows the message itself. Marking on every tap
      // is safe: an existing ⚠ is skipped (REQ-052).
      _highlightInFlight = true;
      (async () => {
        const busyToken = acquireBusy();
        if (busyToken === false) return; // another operation in progress — skip this tap
        showBusy();
        try { await PluginManager.showPluginView(); } catch {}
        try {
          await markOrphanInstance(filePath, page, orphanHit.symbolId, orphanHit.refId, orphanHit.reflinkNumInPage);
        } catch (e) {
          console.error(`${LOG} markOrphanInstance error`, e);
        } finally {
          releaseBusy(busyToken);
        }
        await showResultMessage('This term no longer exists.', true);
      })().finally(() => { _highlightInFlight = false; });
      return;
    }

    if (defHit) {
      _highlightInFlight = true;
      (async () => {
        const busyToken = acquireBusy();
        if (busyToken === false) return; // another operation in progress — skip this tap
        showBusy();
        try { await PluginManager.showPluginView(); } catch {}
        releaseBusy(busyToken);
        try {
          const found = await showSymbolSpotlightAndAwaitDismiss(filePath, page, defHit.symbolId);
          if (found) return; // it owns setIdle()/closePluginView() via the generation guard
        } catch (e) {
          console.error(`${LOG} showSymbolSpotlightAndAwaitDismiss error`, e);
        }
        setIdle();
        try { await PluginManager.closePluginView(); } catch {}
      })().finally(() => { _highlightInFlight = false; });
    }
    return;
  }

  _highlightInFlight = true;
  console.log(`${LOG} onMotionUp: hit ref=${hit.refId} sym=${hit.symbolId} → defPage=${hit.defPage}`);
  (async () => {
    const busyToken = acquireBusy();
    if (busyToken === false) return; // another operation in progress — skip this tap
    showBusy();
    // Don't wait for a frame before showPluginView(): rAF callbacks don't
    // fire while the tablet is idle, and the stalled highlight then corrupts
    // whatever runs when it resumes (B-019/B-032).
    try {
      await PluginManager.showPluginView();
    } catch (e) {
      console.log(`${LOG} onMotionUp: showPluginView threw`, e);
    }
    // Shared by the tap and the moved-term follow-up (CR-062): same arrival
    // check, same spotlight.
    let landed = false;
    const goAndSpotlight = async (defPage: number, token?: number) => {
      // B-052: true only if arrival was confirmed.
      landed = false;
      try {
        landed = await navigateToDefinition(defPage);
      } catch (e) {
        console.error(`${LOG} navigateToDefinition error`, e);
      } finally {
        // Released before the spotlight wait: if the view is torn down during
        // it (screen sleep, B-039), the next button press must not see "Busy".
        if (token !== undefined) releaseBusy(token);
      }
      const outcome = await showHighlightAndAwaitDismiss(hit.filePath, defPage, hit.symbolId, landed);
      console.log(`${LOG} [B-070] onMotionUp: showHighlightAndAwaitDismiss outcome=${outcome} landed=${landed} defPage=${defPage}`);
      return outcome;
    };
    try {
      const outcome = await goAndSpotlight(hit.defPage, busyToken);
      if (outcome === 'shown') return; // it owns setIdle()/closePluginView() via the generation guard
      if (outcome === 'missing') {
        if (!isBusy()) {
          // REQ-130: look for the term elsewhere in the note before calling
          // it gone. Needs the busy guard: it may rewrite links.
          const repairToken = acquireBusy();
          if (repairToken !== false) {
            showBusy();
            let resolution: Awaited<ReturnType<typeof resolveMovedDefinition>> = {status: 'inconclusive'};
            try {
              // Not all granted → stays 'inconclusive' (REQ-134, closes quietly).
              if (await hasPermissions()) {
                const pageRes: any = await PluginFileAPI.getElements(page, filePath);
                const pageEls: any[] = pageRes?.success ? (pageRes.result ?? []) : [];
                resolution = await resolveMovedDefinition(filePath, hit.symbolId, hit.refId, page, pageEls);
              }
            } catch (e) {
              console.error(`${LOG} resolveMovedDefinition error`, e);
            }
            releaseBusy(repairToken);

            if (resolution.status === 'moved') {
              // B-062: the cached defPage on every repaired page is stale —
              // keeping it would trigger this repair again on each tap.
              for (const p of resolution.repairedPages) invalidatePage(p);
              invalidatePage(page);
              // CR-062: go there through the same navigate + spotlight. Only
              // once: a second 'missing' closes quietly, so this can't loop.
              const again = await goAndSpotlight(resolution.newDefPage);
              if (again === 'shown') return;
              if (again === 'not-landed') {
                await showResultMessage(NOT_LANDED_MESSAGE, true);
                return;
              }
              setIdle();
              try { await PluginManager.closePluginView(); } catch {}
              return;
            }
            if (resolution.status === 'gone') {
              // REQ-053/054/120: mark it orphaned and say why. Only claim
              // where the user landed if arrival was confirmed.
              markOrphanInstance(filePath, page, hit.symbolId, hit.refId)
                .catch(e => console.error(`${LOG} markOrphanInstance (fallback) error`, e));
              const message = landed
                ? "This term no longer exists — you've been taken to the page it used to be on."
                : "This term no longer exists.";
              await showResultMessage(message, true);
              return;
            }
            // REQ-134: inconclusive — nothing to show, just close the view.
            setIdle();
            try { await PluginManager.closePluginView(); } catch {}
          }
        }
        return;
      }
      if (outcome === 'not-landed') {
        // REQ-035: the term exists where expected; only arrival is
        // unconfirmed ('inconclusive' = existence unknown, stays silent).
        await showResultMessage(NOT_LANDED_MESSAGE, true);
        return;
      }
      // 'inconclusive' (REQ-121): close quietly — no ⚠, no message.
    } catch (e) {
      console.error(`${LOG} showHighlightAndAwaitDismiss error`, e);
    }
    setIdle();
    try { await PluginManager.closePluginView(); } catch {}
  })().finally(() => { _highlightInFlight = false; });
}

// REQ-163: references whose ink lies partly or entirely outside the page.
async function offPageReferences(filePath: string, page: number, els: any[], defPageOf: (id: string) => number | undefined): Promise<Array<{symbolId: string; refId: string}>> {
  const pageSize = await getPageSizeOrDefault(filePath, page);
  const bounds = {maxX: PointUtils.getRealMaxX(pageSize), maxY: PointUtils.getRealMaxY(pageSize)};
  const groups = new Map<string, any[]>();
  for (const el of els) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const t: any = parseTag(el?.userData);
    if (t.kind !== 'ref' || defPageOf(t.id) === undefined) continue;
    groups.set(`${t.id}:${t.refId}`, [...(groups.get(`${t.id}:${t.refId}`) ?? []), el]);
  }
  const out: Array<{symbolId: string; refId: string}> = [];
  for (const [k, strokeEls] of groups) {
    const ser = (await Promise.all(strokeEls.map(el => serializeStroke(el)))).filter((x): x is NonNullable<typeof x> => x !== null);
    const bb = strokesBoundingBoxEMR(ser, pageSize);
    if (bb && !isInsidePage(bb, bounds)) { const [symbolId, refId] = k.split(':'); out.push({symbolId, refId}); }
  }
  return out;
}

// REQ-162 (CR-058): every page, every reference not properly linked to its
// term's page → the shared link writer.
async function relinkLostReferences(filePath: string, table: {symbols: Array<{id: string; defPage: number}>}): Promise<void> {
  const totalRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const total: number = totalRes?.success ? totalRes.result : 0;
  const pageRes: any = await PluginCommAPI.getCurrentPageNum();
  const currentPage: number = pageRes?.success ? pageRes.result : -1;
  const defPageOf = (id: string) => table.symbols.find(s => s.id === id)?.defPage;
  for (let page = 0; page < total; page++) {
    updateBusyText(`Checking links (page ${page + 1} of ${total})…`);
    const res: any = await getElements(filePath, page);
    if (!res?.success) continue;
    // REQ-163: references lying (partly) off the page are rebuilt in place —
    // which keeps them on the page (REQ-049) and links them.
    const offPage = await offPageReferences(filePath, page, res.result ?? [], defPageOf);
    for (const symbolId of new Set(offPage.map(t => t.symbolId))) {
      console.warn(`${LOG} Repair terms: bringing ${offPage.length} off-page reference(s) back on page=${page}`);
      await rebuildReferences(filePath, page, currentPage, defPageOf(symbolId)!, symbolId, offPage.filter(t => t.symbolId === symbolId).map(t => t.refId));
    }
    const fresh: any = offPage.length > 0 ? await getElements(filePath, page) : res;
    const lost = unlinkedReferences(fresh?.success ? (fresh.result ?? []) : [], defPageOf);
    if (lost.length === 0) continue;
    console.warn(`${LOG} Repair terms: relinking ${lost.length} reference(s) on page=${page}`);
    await linkReferences(filePath, page, lost);
  }
}

// ---- Term Operations lasso button (CR-054) ------------------------------------

// Whether the plugin view is open — shared by the operations below so a
// result message can reuse it (B-057).
interface ViewState { shown: boolean }
async function ensureView(v: ViewState): Promise<void> {
  if (v.shown) return;
  try { await PluginManager.showPluginView(); v.shown = true; } catch {}
}

// REQ-400–450: one button; the selection decides which operations apply.
// One → run it; several → let the user choose (REQ-360–390).
export async function handleTermOperationsButton(): Promise<void> {
  noteButtonPress();
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) return; // already processing — running op's busy view is visible
  const watchdog = setTimeout(() => releaseBusy(busyToken), 60_000);
  const view: ViewState = {shown: false};
  let resultMessage: string | null = null;

  try {
    if (!(await ensureNotePermission())) return;

    const [filePathRes, pageRes]: any[] = await Promise.all([
      PluginCommAPI.getCurrentFilePath(),
      PluginCommAPI.getCurrentPageNum(),
    ]);
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') {
      resultMessage = 'Cannot get current file path.'; return;
    }
    if (!pageRes?.success || typeof pageRes.result !== 'number') {
      resultMessage = 'Cannot get current page.'; return;
    }
    const filePath = filePathRes.result as string;
    const page     = pageRes.result as number;

    const elementsRes: any = await PluginCommAPI.getLassoElements();
    const elements: any[]  = elementsRes?.success ? (elementsRes.result ?? []) : [];
    if (elements.length === 0) { resultMessage = 'Please make a selection first.'; return; }

    const typeCounts: Record<string, number> = {};
    for (const el of elements) typeCounts[el?.type] = (typeCounts[el?.type] ?? 0) + 1;
    console.log(`${LOG} Term Operations page=${page} elements=${elements.length} types=${JSON.stringify(typeCounts)} build=${BUILD_TAG}`);

    try {
      // REQ-142: does tagged ink belong to a term that still exists? A quick
      // check is enough to choose; redefine/assign rescan the whole note
      // before writing (B-046).
      let liveIds = new Set<string>();
      let pageEls: any[] = [];
      if (findDefSymbolIds(elements).length > 0) {
        showBusy();
        await ensureView(view);
        liveIds = liveSymbolIds((await ensureHealthy(filePath)).table);
        const res: any = await getElements(filePath, page);
        pageEls = res?.success ? (res.result ?? []) : [];
      }

      const c = classify(elements, pageEls, liveIds);
      if (c.kind === 'references') resultMessage = await runRecover(filePath, page, elements, view);
      else if (c.kind === 'refusal') resultMessage = c.message;
      else if (c.kind === 'define') resultMessage = await runDefine(filePath, page, elements, liveIds, view);
      else {
        let op: TermOp | null = c.ops[0].op;
        if (c.ops.length > 1) {
          await ensureView(view);
          op = await openChoice(c.ops);
        }
        if (op === 'redefine') resultMessage = await runRedefine(filePath, page, elements, c.symbolId, view);
        else if (op === 'assign' || op === 'detach') resultMessage = await runAssign(filePath, page, elements, c.symbolId, op === 'detach', view);
        else if (op === 'usages') resultMessage = await runUsages(filePath, c.symbolId, view);
      }
    } finally {
      for (const el of elements) { try { el.recycle?.(); } catch {} }
    }
  } catch (e) {
    console.error(`${LOG} handleTermOperationsButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    // B-039: skip the cleanup if a newer invocation has taken over (e.g. this
    // one only resumed because cancelPending() unblocked it).
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: keep the view open for the result message below.
      if (view.shown && !resultMessage) {
        try { await PluginManager.closePluginView(); } catch {}
      }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, view.shown);
}

// REQ-094–097 (CR-004): recover an orphaned term from its reference, or
// explain a live reference (REQ-095).
async function runRecover(filePath: string, page: number, elements: any[], view: ViewState): Promise<string | null> {
  const refSymbolIds = findRefSymbolIds(elements);
  if (refSymbolIds.length > 1) return 'Lasso references to only one term at a time to recover an orphaned term.';
  const [refSymbolId] = refSymbolIds;
  const {table: refTable} = await ensureHealthy(filePath);
  if (refTable.symbols.find(s => s.id === refSymbolId)) {
    // REQ-095: still a live symbol — nothing to recover here.
    return 'This is a reference, not a term — tap it with your finger to jump to the term instead.';
  }
  // REQ-096: confirm before creating. The view stays open for "Working…".
  await ensureView(view);
  const confirmed = await showConfirm('The selected term is an orphan. You can re-create the term - this will insert it in the middle of the page.', 'Create term');
  if (!confirmed) return null;
  showBusy();
  const sourceStrokes = elements.filter(el => {
    if (el?.type !== ELEMENT_TYPES.STROKE) return false;
    const tag = parseTag(el?.userData);
    return tag.kind === 'ref' && tag.id === refSymbolId;
  });
  return recoverOrphanAction(filePath, page, refSymbolId, sourceStrokes);
}

// REQ-010–013: a fresh term from plain ink (REQ-400).
async function runDefine(filePath: string, page: number, elements: any[], liveIds: Set<string>, view: ViewState): Promise<string | null> {
  showBusy();
  await ensureView(view);
  // REQ-142: defineAction refuses any tagged element, live or not — clear a
  // gone term's tags (strokes) and drop its lone ≝ first.
  for (const el of elements) {
    if (el?.type === ELEMENT_TYPES.STROKE) {
      const tag = parseTag(el?.userData);
      if ((tag.kind === 'def' || tag.kind === 'defm' || tag.kind === 'defcontent') && !liveIds.has(tag.id)) {
        el.userData = '';
      }
    }
  }
  const freshElements = elements.filter(el => {
    if (el?.type === ELEMENT_TYPES.TEXT) {
      const tag = parseTag(el?.userData);
      if (tag.kind === 'defmark' && !liveIds.has(tag.id)) return false;
    }
    return true;
  });
  return defineAction(filePath, page, freshElements);
}

// REQ-040–048 (REQ-420/423): every stroke in the selection becomes the new
// name ink — a subset of the old strokes means "keep only this part" —
// except the term's own definition (REQ-117), left untouched if swept in.
async function runRedefine(filePath: string, page: number, elements: any[], symbolId: string, view: ViewState): Promise<string | null> {
  showBusy();
  await ensureView(view);
  // B-046: full disambiguating scan — catches a copy-pasted duplicate
  // before collecting refs to rewrite.
  const {table, duplicateDefs} = await ensureHealthy(filePath, {forceFullScan: true});
  if (!liveSymbolIds(table).has(symbolId)) return 'This term no longer exists — lasso it again.';
  // B-054 extension: the scan re-read every page's tags — clear stale
  // hit-rects note-wide (catches ink moved by hand).
  invalidateAllLoadedPages();
  const contentStrokes = elements.filter(el => {
    if (el?.type !== ELEMENT_TYPES.STROKE) return false;
    const tag = parseTag(el?.userData);
    return !(tag.kind === 'defcontent' && tag.id === symbolId);
  });
  // B-048/REQ-048: two physical copies of the term — refuse rather than guess
  // which is authoritative (guessing wrong corrupts both copies).
  const dupPages = duplicateDefs.get(symbolId);
  if (dupPages) return duplicateCopiesRefusal(dupPages, 'redefining');
  return renameAction(filePath, page, symbolId, contentStrokes, table);
}

// REQ-105–115 (REQ-430/433), and detaching (REQ-440, no confirmation).
async function runAssign(filePath: string, page: number, elements: any[], symbolId: string, detach: boolean, view: ViewState): Promise<string | null> {
  showBusy();
  await ensureView(view);
  // Same rationale as redefine (B-046).
  const {table, duplicateDefs} = await ensureHealthy(filePath, {forceFullScan: true});
  const liveIds = liveSymbolIds(table);
  if (!liveIds.has(symbolId)) return 'This term no longer exists — lasso it again.';
  invalidateAllLoadedPages();
  const dupPages = duplicateDefs.get(symbolId);
  if (dupPages) return duplicateCopiesRefusal(dupPages, 'assigning a definition'); // REQ-113
  if (detach) return assignDefinitionAction(filePath, page, symbolId, []);
  // REQ-105/115: anything lassoed that isn't the term's own name ink is the
  // definition — fresh ink, re-selected definition, or (REQ-142) ink left
  // behind by a different, now-gone term.
  const contentStrokes = elements.filter(el => {
    if (el?.type !== ELEMENT_TYPES.STROKE) return false;
    const tag = parseTag(el?.userData);
    if (tag.kind === 'unknown') return true;
    if (tag.kind === 'defcontent' && tag.id === symbolId) return true;
    if ((tag.kind === 'def' || tag.kind === 'defm' || tag.kind === 'defcontent') && tag.id !== symbolId) {
      return !liveIds.has(tag.id);
    }
    return false;
  });
  return assignDefinitionAction(filePath, page, symbolId, contentStrokes);
}

// REQ-070–078: the term's usages as a result list.
async function runUsages(filePath: string, symbolId: string, view: ViewState): Promise<string | null> {
  showBusy();
  await ensureView(view);
  const out = await showResultList(() => cachedUsages(filePath, symbolId), () => gatherUsages(filePath, symbolId));
  if (out.viewClosed) view.shown = false;
  return out.message;
}

// ---- sidebar button handler ------------------------------------------------

// CR-055 (REQ-460–500): the only toolbar button — opens the Terms picker,
// which inserts a reference or hands over to Find orphans / Repair terms.
export async function handleTermsButton(): Promise<void> {
  noteButtonPress();
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) { showBusyNotice('Busy — please wait.'); return; }
  // Extended watchdog: the user may browse the picker.
  const watchdog = setTimeout(() => releaseBusy(busyToken), 300_000);
  let resultMessage: string | null = null;
  let viewShown = false;
  let next: 'orphans' | 'repair' | null = null;

  try {
    if (!(await ensureNotePermission())) return;

    const filePathRes: any = await PluginCommAPI.getCurrentFilePath();
    const pageRes: any     = await PluginCommAPI.getCurrentPageNum();
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') {
      resultMessage = 'Cannot get current file path.'; return;
    }
    if (!pageRes?.success || typeof pageRes.result !== 'number') {
      resultMessage = 'Cannot get current page.'; return;
    }
    const filePath = filePathRes.result as string;
    const page     = pageRes.result as number;

    // Busy view first: ensureHealthy can take seconds on a full note (B-029).
    showBusy();
    await PluginManager.showPluginView();
    viewShown = true;

    // B-048: duplicate terms aren't checked here — no full scan (REQ-025),
    // and inserting a reference can't corrupt anything; redefine checks.
    const {table: healedTable} = await ensureHealthy(filePath);

    console.log(`${LOG} Terms page=${page} build=${BUILD_TAG}`);
    const choice = await openPicker(healedTable.symbols); // REQ-500: opens even with none
    if (typeof choice === 'string') resultMessage = await insertReferenceAction(filePath, page, healedTable, choice);
    else if (choice) next = choice.action;
  } catch (e) {
    console.error(`${LOG} handleTermsButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    // B-039: see handleTermOperationsButton.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: see handleTermOperationsButton. CR-055: a hand-over keeps the
      // view open too — no flicker.
      if (viewShown && !resultMessage && !next) { try { await PluginManager.closePluginView(); } catch {} }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, viewShown);
  // CR-055: busy is released above, so these don't hit "Busy — please wait."
  if (next === 'orphans') await handleInspectOrphansButton();
  else if (next === 'repair') await handleRepairButton();
}

// ---- result lists (CR-001) ---------------------------------------------------

// Shows a result list — the cached one when there is one (REQ-240), else
// gathered fresh — until the user closes it, picks an entry (REQ-065:
// close, then jump), or hits Refresh (REQ-260: gather again, reshow). The
// plugin view must already be shown. `viewClosed` tells the caller its
// own cleanup mustn't close it a second time.
async function showResultList(
  cached: () => ResultList | undefined,
  gather: () => Promise<ResultList | string>,
): Promise<{message: string | null; viewClosed: boolean}> {
  let list = cached();
  for (;;) {
    if (!list) {
      showBusy();
      const gathered = await gather();
      if (typeof gathered === 'string') return {message: gathered, viewClosed: false};
      list = gathered;
    }
    const choice = await openResults(list);
    if (choice === null) return {message: null, viewClosed: false};
    if (choice === 'refresh') { list = undefined; continue; }
    // REQ-280 (CR-059): open the page and spotlight the picked reference.
    await jumpAndSpotlight(choice.jump, choice.rect);
    return {message: null, viewClosed: true};
  }
}

// ---- Find orphans (button in the Terms picker) -------------------------------

export async function handleInspectOrphansButton(): Promise<void> {
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) { showBusyNotice('Busy — please wait.'); return; }
  const watchdog = setTimeout(() => releaseBusy(busyToken), 300_000);
  let resultMessage: string | null = null;
  let viewShown = false;

  try {
    if (!(await ensureNotePermission())) return;

    const filePathRes: any = await PluginCommAPI.getCurrentFilePath();
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') {
      resultMessage = 'Cannot get current file path.'; return;
    }
    const filePath = filePathRes.result as string;

    showBusy();
    await PluginManager.showPluginView();
    viewShown = true;

    console.log(`${LOG} sidebar "Inspect Orphans" fired build=${BUILD_TAG}`);
    const out = await showResultList(() => cachedOrphans(filePath), () => gatherOrphans(filePath));
    resultMessage = out.message;
    if (out.viewClosed) viewShown = false;
  } catch (e) {
    console.error(`${LOG} handleInspectOrphansButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    // B-039: see handleTermOperationsButton.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: see handleTermOperationsButton.
      if (viewShown && !resultMessage) {
        try { await PluginManager.closePluginView(); } catch {}
      }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, viewShown);
}

// ---- Repair terms (button in the Terms picker, CR-038) -----------------------

export async function handleRepairButton(): Promise<void> {
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) { showBusyNotice('Busy — please wait.'); return; }
  const watchdog = setTimeout(() => releaseBusy(busyToken), 300_000);
  let resultMessage: string | null = null;
  let viewShown = false;

  try {
    if (!(await ensureNotePermission())) return;

    const filePathRes: any = await PluginCommAPI.getCurrentFilePath();
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') {
      resultMessage = 'Cannot get current file path.'; return;
    }
    const filePath = filePathRes.result as string;

    showBusy();
    await PluginManager.showPluginView();
    viewShown = true;

    console.log(`${LOG} sidebar "Repair Terms" fired build=${BUILD_TAG}`);
    // REQ-160/161: the full scan, on demand.
    const {table: repaired} = await ensureHealthy(filePath, {forceFullScan: true});
    // REQ-162 (CR-058): every reference that lost its link gets it back.
    await relinkLostReferences(filePath, repaired);
    // REQ-164 (CR-060): every term gets its ink preview back.
    await repairPreviews(filePath, repaired);
    // B-068: otherwise ink moved by hand keeps reacting at its old spot and
    // not at its new one.
    invalidateAllLoadedPages();
    // B-069: one neutral message — `changed` only covers the table, not
    // whether clearing the tap areas above mattered.
    resultMessage = 'Term and reference tracking has been rechecked and refreshed.';
  } catch (e) {
    console.error(`${LOG} handleRepairButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    // B-039: see handleTermOperationsButton.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: see handleTermOperationsButton.
      if (viewShown && !resultMessage) {
        try { await PluginManager.closePluginView(); } catch {}
      }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, viewShown);
}
