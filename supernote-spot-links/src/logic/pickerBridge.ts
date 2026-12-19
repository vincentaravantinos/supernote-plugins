import {PluginManager} from 'sn-plugin-lib';
import type {AnchorOp, AnchorOpOption} from './anchorOperations';

export type Mode = 'idle' | 'busy' | 'message' | 'highlight' | 'notice' | 'choice';

export interface HighlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface ViewState {
  mode: Mode;
  message: string;
  highlightRects: HighlightRect[];
  choices: AnchorOpOption[];
}

let state: ViewState = {mode: 'idle', message: '', highlightRects: [], choices: []};
let _listener: (() => void) | null = null;
let _resolveMessage: (() => void) | null = null;
let _resolveHighlight: (() => void) | null = null;
let _resolveChoice: ((op: AnchorOp | null) => void) | null = null;

// Bumped whenever a different pop-up (mode) is shown — tells a pending
// reassertPenBlock re-send that its pop-up was replaced (B-078).
let _shownSeq = 0;

function setState(next: Partial<ViewState>) {
  if (next.mode !== undefined && next.mode !== state.mode) _shownSeq++;
  state = {...state, ...next};
  _listener?.();
}

export function getPickerState(): ViewState { return state; }

// B-022: on a cold start mounting can take 20 s, and an operation may set the
// state before App listens here. Call back at once, so that state renders.
export function setPickerListener(fn: (() => void) | null): void {
  _listener = fn;
  fn?.();
}

export function showBusy(): void { setState({mode: 'busy', message: 'Working…'}); }

export function setIdle(): void { setState({mode: 'idle'}); }

// REQ-610: progress text. No-op unless the busy indicator is showing.
export function updateBusyText(text: string): void {
  if (state.mode === 'busy') setState({message: text});
}

// B-078: the host blocks the pen under our view on showPluginView, then
// lifts the block when its touch-region logic detects our content — a pen
// tap on a pop-up would also land as ink on the page (REQ-070). Re-send
// showPluginView once the pop-up is laid out, and again 300 ms later; never
// once that pop-up is gone (a late showPluginView reopens an empty view).
export function reassertPenBlock(mode: Mode): void {
  if (state.mode !== mode) return;
  const seq = _shownSeq;
  const send = () => {
    if (state.mode === mode && _shownSeq === seq) PluginManager.showPluginView().catch(() => {});
  };
  send();
  setTimeout(send, 300);
}

// In our own view, not a native dialog: a pen tap on its OK leaves ink on the
// page (B-026/B-036). Resolves once dismissed.
export function showMessage(text: string): Promise<void> {
  setState({mode: 'message', message: text});
  return new Promise(resolve => { _resolveMessage = resolve; });
}

// REQ-620: self-dismissing; index.ts's showBusyNotice owns the timer.
export function showNotice(text: string): void {
  setState({mode: 'notice', message: text});
}

export function dismissMessage(): void {
  const resolve = _resolveMessage;
  _resolveMessage = null;
  setIdle();
  resolve?.();
}

// REQ-510: the spotlight. Resolves once dismissed (REQ-520).
export function showHighlight(rects: HighlightRect[]): Promise<void> {
  setState({mode: 'highlight', highlightRects: rects});
  return new Promise(resolve => { _resolveHighlight = resolve; });
}

export function dismissHighlight(): void {
  const resolve = _resolveHighlight;
  _resolveHighlight = null;
  setIdle();
  resolve?.();
}

// REQ-030–050: the operations a selection offers; resolves with the chosen
// one, or null when closed.
export function openChoice(choices: AnchorOpOption[]): Promise<AnchorOp | null> {
  setState({mode: 'choice', choices});
  return new Promise(resolve => { _resolveChoice = resolve; });
}

export function chooseOperation(op: AnchorOp | null): void {
  const resolve = _resolveChoice;
  _resolveChoice = null;
  setIdle();
  resolve?.(op);
}

// True while a pop-up waits for a tap. Only then is a torn-down view
// unrecoverable (B-039).
export function isAwaitingInput(): boolean {
  return _resolveMessage !== null || _resolveHighlight !== null || _resolveChoice !== null;
}

// Resolves whatever pop-up is pending as cancelled, so its caller's cleanup
// runs (B-039: after the tablet tore down the view, no tap ever will).
export function cancelPending(): void {
  const resolveMessage = _resolveMessage; _resolveMessage = null;
  const resolveHighlight = _resolveHighlight; _resolveHighlight = null;
  const resolveChoice = _resolveChoice; _resolveChoice = null;
  setIdle();
  resolveMessage?.();
  resolveHighlight?.();
  resolveChoice?.(null);
}
