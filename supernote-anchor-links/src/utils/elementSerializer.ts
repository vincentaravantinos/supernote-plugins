import {PluginCommAPI, PluginFileAPI, PointUtils} from 'sn-plugin-lib';
import {ELEMENT_TYPES, MARK_GLYPH, MARK_FONT_SIZE, MARK_SIZE, MARK_OFFSET_X} from '../constants';
import {SerializedStroke, PageSize} from '../model/types';


// Falls back to the standard page size if the read fails.
export async function getPageSizeOrDefault(filePath: string, page: number): Promise<PageSize> {
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  return sizeRes?.success && sizeRes.result
    ? {width: sizeRes.result.width, height: sizeRes.result.height}
    : {width: 1404, height: 1872};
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

// A near-invisible dot that widens a link's underline (TermDefinition
// CR-041/B-073, copied). The SDK sizes a stroke link from its covered
// strokes and ignores any rect passed (SDK_DOC.md), so the covered strokes'
// box has to grow. Colour 0xFE, never 0xFF: the SDK silently drops a pure
// white stroke while reporting success. EMR and screen axes are swapped
// (SDK_DOC.md §3): screen x ← emrY (inverted), screen y ← emrX.
export async function buildPaddingDotEl(
  bbox: {minX: number; minY: number; maxX: number; maxY: number},
  pageSize: PageSize,
  styleStroke: {thickness: number; layerNum: number; penType: number},
  page: number,
  tag: string,
): Promise<any | null> {
  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);
  const pxToEmrX = pageMaxX / (pageSize.height - 1); // screen-vertical shift -> emrX
  const pxToEmrY = pageMaxY / (pageSize.width - 1);  // screen-horizontal shift -> emrY
  const padOffset = 900; // fixed (~106 px), not scaled by the ink's width (B-073 there)
  const upPx = 35;
  const leftPx = 42;
  const dotX = bbox.maxX - upPx * pxToEmrX;
  const dotY = (bbox.minY - padOffset) + leftPx * pxToEmrY;
  const dotSpan = Math.round(2 * pxToEmrY); // ~2 screen px — a dot, not a line
  const dot: SerializedStroke = {
    thickness: styleStroke.thickness,
    layerNum: styleStroke.layerNum,
    penColor: 0xFE,
    penType: styleStroke.penType,
    srcMaxX: pageMaxX, // bbox is already in this page's EMR space
    srcMaxY: pageMaxY,
    points: [{x: dotX, y: dotY}, {x: dotX + dotSpan, y: dotY + dotSpan}],
    pressures: [1, 1],
  };
  return buildStroke(dot, page, tag, {x: 0, y: 0}, pageSize);
}

// Where the ⚓ goes for an anchor whose ink spans screenRect: right of the
// ink, vertically centred (REQ-210) — before any clamp to the page.
function markLeft(screenRect: {right: number}): number {
  return screenRect.right - MARK_SIZE / 2 + MARK_OFFSET_X;
}

// REQ-220: false when the ⚓ can't sit right of the ink without being
// clamped back toward (or over) it.
export function markFitsRight(screenRect: {right: number}, pageSize: PageSize): boolean {
  return markLeft(screenRect) + MARK_SIZE <= pageSize.width - 1;
}

// The ⚓ TEXT element. `userData` = buildMarkTag(…).
export async function buildMarkEl(
  userData: string,
  screenRect: {left: number; top: number; right: number; bottom: number},
  page: number,
  pageSize: PageSize,
): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.TEXT);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;

  const W = pageSize.width - 1;
  const H = pageSize.height - 1;
  const left = Math.min(W - MARK_SIZE, Math.max(0, markLeft(screenRect)));
  // The ⚓ sits on the box's second line (see textContentFull), so the box
  // starts higher to keep the glyph level with the ink.
  const top  = Math.min(H - MARK_SIZE, Math.max(0, Math.round((screenRect.top + screenRect.bottom) / 2 - MARK_SIZE * 0.75)));

  el.textBox = {
    fontSize:           MARK_FONT_SIZE,
    // On the tablet the ⚓ overflows the top of its line and is cut off
    // there (wider box fixed the right side only); an empty first line
    // gives it room. On-device experiment, 2026-12-19.
    textContentFull:    '\n' + MARK_GLYPH,
    textRect:           {left, top, right: left + MARK_SIZE, bottom: top + MARK_SIZE},
    textAlign:          0,
    textBold:           0,
    textItalics:        0,
    textFrameWidthType: 0,
    textFrameStyle:     0,
    textEditable:       0,
  };
  el.userData = userData;
  el.pageNum  = page;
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
