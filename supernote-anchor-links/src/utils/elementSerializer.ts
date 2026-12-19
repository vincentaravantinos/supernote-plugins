import {FileUtils, PluginCommAPI, PluginFileAPI, PluginManager, PointUtils} from 'sn-plugin-lib';
import {
  LOG, ELEMENT_TYPES, DEFMARK_GLYPH, DEFMARK_FONT_SIZE, DEFMARK_SIZE, DEFMARK_OFFSET_X,
  DEFLINE_PEN_COLOR, DEFLINE_PEN_TYPE, DEFLINE_PEN_WIDTH, DEFLINE_PAD, PREVIEW_LASSO_PAD,
} from '../constants';
import {SerializedStroke, PageSize} from '../model/types';
import {buildDefMarkTag, buildDefLineTag} from './tags';

// Falls back to the standard page size if the read fails.
export async function getPageSizeOrDefault(filePath: string, page: number): Promise<PageSize> {
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  return sizeRes?.success && sizeRes.result
    ? {width: sizeRes.result.width, height: sizeRes.result.height}
    : {width: 1404, height: 1872};
}

// CR-068: a rough preview (selection not exactly the term's strokes) has its
// own file name, so Repair terms can tell it apart and retake it.
export const previewName = (symbolId: string, rough: boolean) => `preview_${symbolId}${rough ? '_rough' : ''}.png`;
export const isRoughPreview = (path: string) => path.endsWith('_rough.png');

// Captures the active lasso, whatever it is — the caller makes sure it's the
// right one. Never throws: a missing preview is never fatal.
export async function capturePreviewPng(callerLabel: string, symbolId: string, rough = false): Promise<string | undefined> {
  try {
    const pluginDir = await PluginManager.getPluginDirPath();
    if (!pluginDir) throw new Error('no plugin dir');
    const previewFile = `${pluginDir}/${previewName(symbolId, rough)}`;
    const prevRes: any = await PluginCommAPI.generateLassoPreview(previewFile);
    if (prevRes?.success && prevRes.result?.imagePath) return prevRes.result.imagePath;
    console.warn(`${LOG} ${callerLabel}: generateLassoPreview failed`, prevRes);
  } catch (e) {
    console.warn(`${LOG} ${callerLabel}: preview capture threw`, e);
  }
  return undefined;
}

// B-097: a term whose ink changed but got no new preview must not keep
// the image of its old ink — Repair terms and recovery link back any
// preview file they find. Deletes the clean and/or rough image (CR-068).
// Never throws.
export async function deletePreviewPng(
  callerLabel: string, symbolId: string, which: {clean: boolean; rough: boolean} = {clean: true, rough: true},
): Promise<void> {
  try {
    const pluginDir = await PluginManager.getPluginDirPath();
    if (!pluginDir) return;
    for (const rough of [false, true]) {
      if (!(rough ? which.rough : which.clean)) continue;
      const ok = await FileUtils.deleteFile(`${pluginDir}/${previewName(symbolId, rough)}`);
      console.log(`${LOG} ${callerLabel}: old ${rough ? 'rough ' : ''}preview of ${symbolId} deleted=${ok}`);
    }
  } catch (e) {
    console.warn(`${LOG} ${callerLabel}: deleting old preview threw`, e);
  }
}

// Lassoes a term's strokes (on the shown page), captures, dismisses. Reached
// only through captureTermPreview. B-090: the image is exactly the selection
// — or, if nothing got selected, whatever lasso was already active. CR-068: a
// rough preview beats none, so one of the term's strokes is enough; with none
// of them, the image could show unrelated ink or just the ≝.
export async function captureLassoPreview(
  inkEls: any[],
  pageSize: PageSize,
  symbolId: string,
  callerLabel: string,
): Promise<string | undefined> {
  try {
    const rect = await strokesScreenRect(inkEls, pageSize, PREVIEW_LASSO_PAD);
    if (!rect) return undefined;
    const inkNums: number[] = inkEls.map(el => el.numInPage);
    const lassoRes: any = await PluginCommAPI.lassoElements(rect);
    let path: string | undefined;
    if (lassoRes?.success && lassoRes.result !== false) {
      const selRes: any = await PluginCommAPI.getLassoElements();
      const selected: number[] = (selRes?.success ? selRes.result ?? [] : []).map((e: any) => e.numInPage);
      const want = new Set(inkNums);
      const exact = selected.length === want.size && selected.every(n => want.has(n));
      if (selected.some(n => want.has(n))) {
        if (!exact) console.warn(`${LOG} ${callerLabel}: preview lasso selected [${selected}], term ink is [${inkNums}] — rough preview`);
        path = await capturePreviewPng(callerLabel, symbolId, !exact);
        // Drop the other variant, so no stale image is linked back later (B-097).
        if (path) await deletePreviewPng(callerLabel, symbolId, {clean: !exact, rough: exact});
      } else {
        console.warn(`${LOG} ${callerLabel}: preview lasso selected [${selected}], none of term ink [${inkNums}] — no preview`);
      }
    } else {
      console.warn(`${LOG} ${callerLabel}: preview lasso selected nothing — no preview`, lassoRes);
    }
    await PluginCommAPI.setLassoBoxState(2);
    return path;
  } catch (e) {
    console.warn(`${LOG} ${callerLabel}: preview capture threw`, e);
    return undefined;
  }
}

async function drainAccessor<T>(accessor: any): Promise<T[]> {
  if (!accessor || typeof accessor.size !== 'function') return [];
  const n: number = await accessor.size();
  if (!n || n <= 0) return [];
  return await accessor.getRange(0, n);
}

export async function serializeStroke(el: any): Promise<SerializedStroke | null> {
  if (el?.type !== ELEMENT_TYPES.STROKE || !el.stroke) return null;
  const points = await drainAccessor<{x: number; y: number}>(el.stroke.points);
  const pressures = await drainAccessor<number>(el.stroke.pressures);
  return {
    thickness: el.thickness ?? 1,
    layerNum: el.layerNum ?? 0,
    penColor: el.stroke.penColor ?? 0,
    penType: el.stroke.penType ?? 10,
    srcMaxX: typeof el.maxX === 'number' && el.maxX > 0 ? el.maxX : 0,
    srcMaxY: typeof el.maxY === 'number' && el.maxY > 0 ? el.maxY : 0,
    points: points.map(p => ({x: p.x, y: p.y})),
    pressures: pressures.slice(),
  };
}

// New stroke from serialized data, rescaled from its source EMR space
// (srcMaxX/Y) to the page's, then shifted by emrDelta (page EMR units).
export async function buildStroke(
  data: SerializedStroke,
  page: number,
  userData: string,
  emrDelta: {x: number; y: number},
  pageSize: PageSize,
): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.STROKE);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;

  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);
  const sx = data.srcMaxX > 0 ? pageMaxX / data.srcMaxX : 1;
  const sy = data.srcMaxY > 0 ? pageMaxY / data.srcMaxY : 1;

  el.thickness = data.thickness;
  el.pageNum = page;
  el.layerNum = data.layerNum;
  el.userData = userData;
  if (!el.stroke) el.stroke = {};
  el.stroke.penColor = data.penColor;
  el.stroke.penType = data.penType;

  const scaled = data.points.map(p => ({
    x: Math.round(p.x * sx + emrDelta.x),
    y: Math.round(p.y * sy + emrDelta.y),
  }));
  if (scaled.length > 0) {
    await el.stroke.points.setRange(0, scaled.length, scaled);
  }
  if (data.pressures.length > 0) {
    await el.stroke.pressures.setRange(0, data.pressures.length, data.pressures);
  }
  return el;
}

// Where the ≝ goes for a term whose ink spans screenRect: right of the
// ink, vertically centred (REQ-011) — before any clamp to the page.
function defMarkLeft(screenRect: {right: number}): number {
  return screenRect.right - DEFMARK_SIZE / 2 + DEFMARK_OFFSET_X;
}

// B-098 / REQ-014: false when the ≝ can't sit right of the ink without
// being clamped back toward (or over) it — the preview lasso would then
// touch the ≝ and pick it up.
export function defMarkFitsRight(screenRect: {right: number}, pageSize: PageSize): boolean {
  return defMarkLeft(screenRect) + DEFMARK_SIZE <= pageSize.width - 1;
}

export async function buildDefMarkEl(
  symbolId: string,
  screenRect: {left: number; top: number; right: number; bottom: number},
  page: number,
  pageSize: PageSize,
): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.TEXT);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;

  const W = pageSize.width - 1;
  const H = pageSize.height - 1;
  const left = Math.min(W - DEFMARK_SIZE, Math.max(0, defMarkLeft(screenRect)));
  const top  = Math.min(H - DEFMARK_SIZE, Math.max(0, Math.round((screenRect.top + screenRect.bottom) / 2 - DEFMARK_SIZE / 2)));

  el.textBox = {
    fontSize:           DEFMARK_FONT_SIZE,
    textContentFull:    DEFMARK_GLYPH,
    textRect:           {left, top, right: left + DEFMARK_SIZE, bottom: top + DEFMARK_SIZE},
    textAlign:          0,
    textBold:           0,
    textItalics:        0,
    textFrameWidthType: 0,
    textFrameStyle:     0,
    textEditable:       0,
  };
  el.userData = buildDefMarkTag(symbolId);
  el.pageNum  = page;
  return el;
}

// The term's underline (F-011): a plain line, no navigation.
export async function buildDefLineEl(
  symbolId: string,
  screenRect: {left: number; top: number; right: number; bottom: number},
  page: number,
  pageSize: PageSize,
): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.GEO);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;

  const H = pageSize.height - 1;
  const y = Math.min(H, screenRect.bottom + DEFLINE_PAD);

  el.pageNum  = page;
  el.userData = buildDefLineTag(symbolId);
  el.geometry = {
    type:   'GEO_polygon',
    penColor: DEFLINE_PEN_COLOR,
    penType:  DEFLINE_PEN_TYPE,
    penWidth: DEFLINE_PEN_WIDTH,
    showLassoAfterInsert: false,
    points: [
      {x: screenRect.left,  y},
      {x: screenRect.right, y},
    ],
    ellipseCenterPoint: null,
    ellipseMajorAxisRadius: 0,
    ellipseMinorAxisRadius: 0,
    ellipseAngle: 0,
  };
  return el;
}

// Bounding box of serialized strokes in page-EMR space, after rescaling.
// Returns null if no points.
export function strokesBoundingBoxEMR(
  strokes: SerializedStroke[],
  pageSize: PageSize,
): {minX: number; minY: number; maxX: number; maxY: number} | null {
  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes) {
    const sx = s.srcMaxX > 0 ? pageMaxX / s.srcMaxX : 1;
    const sy = s.srcMaxY > 0 ? pageMaxY / s.srcMaxY : 1;
    for (const p of s.points) {
      const rx = p.x * sx, ry = p.y * sy;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
  }
  if (minX === Infinity) return null;
  return {minX, minY, maxX, maxY};
}

// Convert an EMR bounding box to a screen-px rect (SDK_DOC.md §3, Coordinates):
//   screen.x = (W-1) - emrY * (W-1) / pageMaxY
//   screen.y =  emrX * (H-1) / pageMaxX
// EMR x-axis maps to screen y-axis; EMR y-axis maps to screen x-axis (swapped).
//
// B-077: the page scale is derived here, never passed in — the bbox is
// always page-scale (strokesBoundingBoxEMR already converted each stroke),
// and passing a stroke's own maxX/maxY scaled foreign strokes twice.
export function emrBboxToScreenRect(
  bbox: {minX: number; minY: number; maxX: number; maxY: number},
  pageSize: PageSize,
  padding = 0,
): {left: number; top: number; right: number; bottom: number} {
  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);
  const W = pageSize.width - 1;
  const H = pageSize.height - 1;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
  return {
    left:   clamp(W - (bbox.maxY + padding) * W / pageMaxY, 0, W),
    right:  clamp(W - (bbox.minY - padding) * W / pageMaxY, 0, W),
    top:    clamp((bbox.minX - padding) * H / pageMaxX, 0, H),
    bottom: clamp((bbox.maxX + padding) * H / pageMaxX, 0, H),
  };
}

// Serialized strokes, the unreadable ones dropped.
export async function serializeStrokes(els: any[]): Promise<SerializedStroke[]> {
  return (await Promise.all(els.map(el => serializeStroke(el)))).filter((s): s is SerializedStroke => s !== null);
}

// Screen-px outline of serialized strokes, `padding` EMR units wider on every
// side. Null if there are no points.
export function serializedScreenRect(
  strokes: SerializedStroke[],
  pageSize: PageSize,
  padding = 0,
): {left: number; top: number; right: number; bottom: number} | null {
  const bbox = strokesBoundingBoxEMR(strokes, pageSize);
  return bbox ? emrBboxToScreenRect(bbox, pageSize, padding) : null;
}

// Same, from stroke elements.
export async function strokesScreenRect(
  els: any[],
  pageSize: PageSize,
  padding = 0,
): Promise<{left: number; top: number; right: number; bottom: number} | null> {
  return serializedScreenRect(await serializeStrokes(els), pageSize, padding);
}

// CR-041/CR-042: a near-invisible dot that widens a reference's underline. The
// SDK sizes a stroke link from its covered strokes and ignores any rect passed
// (SDK_DOC.md), so the strokes' own bounding box has to grow.
//
// `bbox`: the strokes' box *before* `emrDelta`; `styleStroke`: the stroke
// whose thickness, layer and pen to match.
//
// Colour 0xFE, never 0xFF: the SDK silently drops a pure white stroke while
// reporting success.
//
// EMR and screen axes are swapped (SDK_DOC.md §3): screen x ← emrY (inverted),
// screen y ← emrX.
export async function buildRefPaddingDotEl(
  bbox: {minX: number; minY: number; maxX: number; maxY: number},
  pageMaxX: number,
  pageMaxY: number,
  pageSize: PageSize,
  styleStroke: {thickness: number; layerNum: number; penType: number},
  page: number,
  tag: string,
  emrDelta: {x: number; y: number},
): Promise<any | null> {
  const pxToEmrX = pageMaxX / (pageSize.height - 1); // screen-vertical shift -> emrX
  const pxToEmrY = pageMaxY / (pageSize.width - 1);  // screen-horizontal shift -> emrY
  // B-073: fixed (~106 px), not scaled by the term's width — that left it too
  // close on narrow terms. See DECISIONS.md.
  const padOffset = 900;
  const upPx = 35;
  const leftPx = 42;
  const dotX = bbox.maxX - upPx * pxToEmrX;
  const dotY = (bbox.minY - padOffset) + leftPx * pxToEmrY;
  const dotSpan = Math.round(2 * pxToEmrY); // ~2 screen px — a dot, not a line
  const dotStroke: SerializedStroke = {
    thickness: styleStroke.thickness,
    layerNum: styleStroke.layerNum,
    penColor: 0xFE, // not 0xFF, see above
    penType: styleStroke.penType,
    // bbox is already in this page's EMR space — the source max would rescale
    // it twice.
    srcMaxX: pageMaxX,
    srcMaxY: pageMaxY,
    points: [{x: dotX, y: dotY}, {x: dotX + dotSpan, y: dotY + dotSpan}],
    pressures: [1, 1],
  };
  return buildStroke(dotStroke, page, tag, emrDelta, pageSize);
}
