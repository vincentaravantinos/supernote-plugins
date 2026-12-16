import {PluginFileAPI} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {ParsedTag} from '../model/types';
import {parseTag} from '../utils/tags';

export interface TaggedElement {
  el: any;
  numInPage: number;
  tag: ParsedTag;
}

// PluginFileAPI.getElements takes (page, notePath) — reversed vs. every other
// file API (SDK_DOC.md). symbolTable.ts adds a timeout and retries.
export function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

// Read a page until `accept(elements)` holds, up to `tries` reads
// `delayMs` apart; returns the last read. B-084: a read right after a
// write + reload can report success with an empty page while the host is
// still reloading it — use this wherever just-written elements must be
// found again. Never for reads where "not there" is a valid answer.
export async function getElementsUntil(
  filePath: string,
  page: number,
  accept: (elements: any[]) => boolean,
  tries = 6,
  delayMs = 300,
): Promise<any> {
  let res: any;
  for (let i = 0; i < tries; i++) {
    if (i > 0) await new Promise(r => setTimeout(r, delayMs));
    res = await getElements(filePath, page);
    if (res?.success && accept(res.result ?? [])) return res;
  }
  return res;
}

export interface CheckedSymbolElements {
  // false = the read itself failed; true + empty = nothing there (B-052).
  success: boolean;
  elements: TaggedElement[];
}

// For callers that must tell "confirmed missing" from "couldn't check".
export async function resolveSymbolElementsOnPageChecked(
  filePath: string,
  page: number,
  symbolId: string,
  kinds: Array<ParsedTag['kind']>,
): Promise<CheckedSymbolElements> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return {success: false, elements: []};
  const elements: any[] = res.result ?? [];
  const out: TaggedElement[] = [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (!kinds.includes(tag.kind)) continue;
    const belongsToSymbol =
      (tag.kind === 'def'        && tag.id === symbolId) ||
      (tag.kind === 'defm'       && tag.id === symbolId) ||
      (tag.kind === 'defmark'    && tag.id === symbolId) ||
      (tag.kind === 'defline'    && tag.id === symbolId) ||
      (tag.kind === 'defcontent' && tag.id === symbolId) ||
      (tag.kind === 'ref'        && tag.id === symbolId);
    if (belongsToSymbol) out.push({el, numInPage: el.numInPage as number, tag});
  }
  return {success: true, elements: out};
}

// Same, but a failed read counts as "nothing here".
export async function resolveSymbolElementsOnPage(
  filePath: string,
  page: number,
  symbolId: string,
  kinds: Array<ParsedTag['kind']>,
): Promise<TaggedElement[]> {
  return (await resolveSymbolElementsOnPageChecked(filePath, page, symbolId, kinds)).elements;
}

// One reference's strokes, including its padding dot (TD_REFPAD).
export async function resolveRefInstanceOnPage(
  filePath: string,
  page: number,
  symbolId: string,
  refId: string,
): Promise<TaggedElement[]> {
  const isMine = (el: any) => {
    const tag = parseTag(el?.userData);
    return (tag.kind === 'ref' || tag.kind === 'refpad') && tag.id === symbolId && tag.refId === refId;
  };
  const res: any = await getElements(filePath, page);
  if (!res?.success) return [];
  const elements: any[] = res.result ?? [];
  const out: TaggedElement[] = [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (isMine(el)) {
      out.push({el, numInPage: el.numInPage as number, tag});
    }
  }
  return out;
}

// One link's own strokes — unlike resolveRefInstanceOnPage, which returns
// every pasted copy sharing the refId (B-042).
export async function resolveReflinkInstanceStrokes(
  filePath: string,
  page: number,
  reflinkNumInPage: number,
): Promise<TaggedElement[]> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return [];
  const elements: any[] = res.result ?? [];
  const linkEl = elements.find(el => el.numInPage === reflinkNumInPage);
  const controlNums: number[] | undefined = linkEl?.link?.controlTrailNums;
  if (!controlNums) return [];
  const out: TaggedElement[] = [];
  for (const el of elements) {
    if (!controlNums.includes(el.numInPage)) continue;
    out.push({el, numInPage: el.numInPage as number, tag: parseTag(el?.userData)});
  }
  return out;
}
