/**
 * Marker overlay: highlighter strokes in scene space for command context.
 * Never writes into the Excalidraw scene.
 */
import {
  unsysCanvasMarkRect,
  type UnsysCanvasRect,
} from "@/lib/work-canvas/work-canvas-geometry";
import {
  unsysCanvasSegmentsIntersect,
  type UnsysCanvasPoint,
} from "@/lib/work-canvas/work-canvas-lasso";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_MARKER_LABEL = "Marker";
export const UNSYS_CANVAS_MARKER_CLEAR_LABEL = "Clear marker";
export const UNSYS_CANVAS_MARKER_COMMAND_ID = "marker";
export const UNSYS_CANVAS_MARKER_CLEAR_COMMAND_ID = "clear-marker";
export const UNSYS_CANVAS_MARKER_SHORTCUT = "K";
export const UNSYS_CANVAS_MARKER_BOUNDS_ID = "unsys-marker-bounds";
export const UNSYS_CANVAS_MARKER_BOUNDS_TYPE = "marker-bounds";
export const UNSYS_CANVAS_MARKER_RADIUS = 18;

export type UnsysCanvasMarkerStroke = {
  id: string;
  points: UnsysCanvasPoint[];
  radius: number;
};

export type UnsysCanvasTextWordBox = {
  text: string;
  rect: UnsysCanvasRect;
  line: number;
  index: number;
};

export type UnsysCanvasMarkerContext = {
  strokes: UnsysCanvasMarkerStroke[];
  excerpts: string[];
  elements: UnsysCanvasElement[];
  commandElements: UnsysCanvasElement[];
  markedBounds: UnsysCanvasRect | null;
};

function finite(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function hypot2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function unsysCanvasPointToSegmentDistance(
  point: UnsysCanvasPoint,
  a: UnsysCanvasPoint,
  b: UnsysCanvasPoint,
): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 < 1e-12) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = clamp01(((point.x - a.x) * abx + (point.y - a.y) * aby) / len2);
  return Math.hypot(point.x - (a.x + t * abx), point.y - (a.y + t * aby));
}

function distPointRect(point: UnsysCanvasPoint, rect: UnsysCanvasRect): number {
  const dx = Math.max(rect.minX - point.x, 0, point.x - rect.maxX);
  const dy = Math.max(rect.minY - point.y, 0, point.y - rect.maxY);
  return Math.hypot(dx, dy);
}

function closestPointOnSegment(
  point: UnsysCanvasPoint,
  a: UnsysCanvasPoint,
  b: UnsysCanvasPoint,
): UnsysCanvasPoint {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 < 1e-12) return a;
  const t = clamp01(((point.x - a.x) * abx + (point.y - a.y) * aby) / len2);
  return { x: a.x + t * abx, y: a.y + t * aby };
}

export function unsysCanvasStrokeHitsRect(
  stroke: Pick<UnsysCanvasMarkerStroke, "points" | "radius">,
  rect: UnsysCanvasRect | null | undefined,
): boolean {
  if (!rect) return false;
  const radius = Math.max(0, finite(stroke.radius, UNSYS_CANVAS_MARKER_RADIUS));
  const points = (stroke.points ?? []).filter(
    (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
  );
  if (!points.length) return false;
  const corners: UnsysCanvasPoint[] = [
    { x: rect.minX, y: rect.minY },
    { x: rect.maxX, y: rect.minY },
    { x: rect.maxX, y: rect.maxY },
    { x: rect.minX, y: rect.maxY },
  ];
  const edges: Array<[UnsysCanvasPoint, UnsysCanvasPoint]> = [
    [corners[0]!, corners[1]!],
    [corners[1]!, corners[2]!],
    [corners[2]!, corners[3]!],
    [corners[3]!, corners[0]!],
  ];
  const center = {
    x: (rect.minX + rect.maxX) / 2,
    y: (rect.minY + rect.maxY) / 2,
  };
  const hitPoint = (point: UnsysCanvasPoint) => distPointRect(point, rect) <= radius + 1e-6;
  if (points.length === 1) return hitPoint(points[0]!);
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (hitPoint(a) || hitPoint(b)) return true;
    const nearest = closestPointOnSegment(center, a, b);
    if (distPointRect(nearest, rect) <= radius + 1e-6) return true;
    if (corners.some((corner) => unsysCanvasPointToSegmentDistance(corner, a, b) <= radius + 1e-6)) {
      return true;
    }
    for (const [c, d] of edges) {
      if (unsysCanvasSegmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

export function unsysCanvasMarkerStrokeBounds(
  stroke: Pick<UnsysCanvasMarkerStroke, "points" | "radius">,
): UnsysCanvasRect | null {
  const points = (stroke.points ?? []).filter(
    (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
  );
  if (!points.length) return null;
  const radius = Math.max(0, finite(stroke.radius, UNSYS_CANVAS_MARKER_RADIUS));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return {
    minX: minX - radius,
    minY: minY - radius,
    maxX: maxX + radius,
    maxY: maxY + radius,
  };
}

export function unsysCanvasUnionRects(
  rects: readonly (UnsysCanvasRect | null | undefined)[],
): UnsysCanvasRect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let any = false;
  for (const rect of rects) {
    if (!rect) continue;
    any = true;
    minX = Math.min(minX, rect.minX);
    minY = Math.min(minY, rect.minY);
    maxX = Math.max(maxX, rect.maxX);
    maxY = Math.max(maxY, rect.maxY);
  }
  if (!any) return null;
  return { minX, minY, maxX, maxY };
}

function elementStrokePoints(el: UnsysCanvasElement): UnsysCanvasPoint[] {
  const x = finite(el.x);
  const y = finite(el.y);
  const points = Array.isArray(el.points) ? el.points : [];
  const out: UnsysCanvasPoint[] = [];
  for (const point of points) {
    if (!Array.isArray(point) || point.length < 2) continue;
    const px = x + finite(point[0]);
    const py = y + finite(point[1]);
    if (Number.isFinite(px) && Number.isFinite(py)) out.push({ x: px, y: py });
  }
  return out;
}

export function unsysCanvasMarkerHitsElement(
  strokes: readonly UnsysCanvasMarkerStroke[],
  el: UnsysCanvasElement | null | undefined,
): boolean {
  if (!el || el.isDeleted || !strokes.length) return false;
  const rect = unsysCanvasMarkRect(el);
  if (rect && strokes.some((stroke) => unsysCanvasStrokeHitsRect(stroke, rect))) return true;
  const strokePoints = elementStrokePoints(el);
  if (!strokePoints.length) return false;
  for (const marker of strokes) {
    const radius = Math.max(0, finite(marker.radius, UNSYS_CANVAS_MARKER_RADIUS));
    const path = marker.points ?? [];
    for (const point of strokePoints) {
      if (path.length === 1 && Math.hypot(point.x - path[0]!.x, point.y - path[0]!.y) <= radius) {
        return true;
      }
      for (let i = 0; i < path.length - 1; i += 1) {
        if (unsysCanvasPointToSegmentDistance(point, path[i]!, path[i + 1]!) <= radius) return true;
      }
    }
    for (let i = 0; i < strokePoints.length - 1; i += 1) {
      if (
        unsysCanvasStrokeHitsRect(marker, {
          minX: Math.min(strokePoints[i]!.x, strokePoints[i + 1]!.x),
          maxX: Math.max(strokePoints[i]!.x, strokePoints[i + 1]!.x),
          minY: Math.min(strokePoints[i]!.y, strokePoints[i + 1]!.y),
          maxY: Math.max(strokePoints[i]!.y, strokePoints[i + 1]!.y),
        })
      ) {
        return true;
      }
    }
  }
  return false;
}

function cssFontForFamily(fontFamily: number, fontSize: number): string {
  const family =
    fontFamily === 2
      ? "Helvetica, Arial, sans-serif"
      : fontFamily === 3
        ? "Cascadia, Consolas, monospace"
        : "Virgil, Segoe UI Emoji, sans-serif";
  return `${Math.max(8, fontSize)}px ${family}`;
}

/** Proportional glyph widths when Canvas 2D measureText is unavailable (Node tests). */
export function unsysCanvasEstimateGlyphWidth(text: string, fontSize: number): number {
  const size = Math.max(8, fontSize);
  let width = 0;
  for (const ch of text) {
    if (ch === " " || ch === "\t") width += size * 0.33;
    else if (",.;:!'".includes(ch)) width += size * 0.28;
    else if ("iIlj1".includes(ch)) width += size * 0.3;
    else if ("mwMW@".includes(ch)) width += size * 0.82;
    else width += size * 0.56;
  }
  return width;
}

let measureCtx: CanvasRenderingContext2D | null | undefined;

function canvasMeasureContext(): CanvasRenderingContext2D | null {
  if (measureCtx !== undefined) return measureCtx;
  try {
    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(1, 1);
      measureCtx = canvas.getContext("2d") as unknown as CanvasRenderingContext2D | null;
      return measureCtx;
    }
    if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      measureCtx = canvas.getContext("2d");
      return measureCtx;
    }
  } catch {
    /* Node / jsdom without canvas */
  }
  measureCtx = null;
  return null;
}

export function unsysCanvasMeasureTextWidth(
  text: string,
  fontSize: number,
  fontFamily = 1,
): number {
  const ctx = canvasMeasureContext();
  if (ctx) {
    ctx.font = cssFontForFamily(fontFamily, fontSize);
    const width = ctx.measureText(text).width;
    if (Number.isFinite(width) && width > 0) return width;
  }
  return unsysCanvasEstimateGlyphWidth(text, fontSize);
}

export function unsysCanvasRenderedTextLines(el: UnsysCanvasElement): string[] {
  const rendered = String(el.text ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\u000b/g, "\n");
  if (rendered.length) return rendered.split("\n");
  return [];
}

export function unsysCanvasTextLineHeightPx(el: UnsysCanvasElement, lineCount: number): number {
  const fontSize = Math.max(8, finite(el.fontSize, 20));
  const lineHeight = finite(el.lineHeight, 1.25) || 1.25;
  const fromFont = fontSize * lineHeight;
  const height = finite(el.height);
  if (lineCount > 0 && height > 0) return height / lineCount;
  return fromFont;
}

function rotateAround(
  point: UnsysCanvasPoint,
  origin: UnsysCanvasPoint,
  angle: number,
): UnsysCanvasPoint {
  if (!angle) return point;
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  };
}

function lineOriginX(
  boxX: number,
  boxWidth: number,
  lineWidth: number,
  textAlign: string,
): number {
  if (textAlign === "center") return boxX + (boxWidth - lineWidth) / 2;
  if (textAlign === "right") return boxX + boxWidth - lineWidth;
  return boxX;
}

export function unsysCanvasTextWordBoxes(el: UnsysCanvasElement): UnsysCanvasTextWordBox[] {
  if (el.isDeleted) return [];
  const lines = unsysCanvasRenderedTextLines(el);
  if (!lines.length || !lines.some((line) => line.trim())) return [];
  const x = finite(el.x);
  const y = finite(el.y);
  const width = Math.max(1, finite(el.width, 1));
  const height = Math.max(0, finite(el.height));
  const fontSize = Math.max(8, finite(el.fontSize, 20));
  const fontFamily = Number(el.fontFamily) || 1;
  const textAlign = String(el.textAlign || "left").toLowerCase();
  const verticalAlign = String(el.verticalAlign || "top").toLowerCase();
  const linePx = unsysCanvasTextLineHeightPx(el, lines.length);
  const contentH = linePx * lines.length;
  let originY = y;
  if (verticalAlign === "middle") originY = y + (height - contentH) / 2;
  else if (verticalAlign === "bottom") originY = y + height - contentH;
  const boxes: UnsysCanvasTextWordBox[] = [];
  let index = 0;
  lines.forEach((line, lineIndex) => {
    const lineWidth = unsysCanvasMeasureTextWidth(line, fontSize, fontFamily);
    const startX = lineOriginX(x, width, lineWidth, textAlign);
    const rowY = originY + lineIndex * linePx;
    const re = /\S+/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(line))) {
      const word = match[0]!;
      const prefix = line.slice(0, match.index);
      const minX = startX + unsysCanvasMeasureTextWidth(prefix, fontSize, fontFamily);
      const wordW = unsysCanvasMeasureTextWidth(word, fontSize, fontFamily);
      boxes.push({
        text: word,
        line: lineIndex,
        index,
        rect: {
          minX,
          minY: rowY,
          maxX: minX + Math.max(1, wordW),
          maxY: rowY + linePx,
        },
      });
      index += 1;
    }
  });
  return boxes;
}

function phrasesFromMarkedWords(words: readonly UnsysCanvasTextWordBox[]): string[] {
  if (!words.length) return [];
  const phrases: string[] = [];
  let current: string[] = [];
  let prev: UnsysCanvasTextWordBox | null = null;
  for (const word of words) {
    if (prev && word.line === prev.line && word.index === prev.index + 1) {
      current.push(word.text);
    } else {
      if (current.length) phrases.push(current.join(" "));
      current = [word.text];
    }
    prev = word;
  }
  if (current.length) phrases.push(current.join(" "));
  return phrases;
}

/** Core of the airbrush, not the outer blur. Never as tall as a neighboring line. */
export function unsysCanvasMarkerWordHitRadius(
  stroke: Pick<UnsysCanvasMarkerStroke, "radius">,
  lineHeight: number,
): number {
  const visual = Math.max(0, finite(stroke.radius, UNSYS_CANVAS_MARKER_RADIUS));
  const line = Math.max(8, finite(lineHeight, 20));
  return Math.min(visual * 0.52, line * 0.36);
}

function insetWordRect(rect: UnsysCanvasRect, lineHeight: number): UnsysCanvasRect {
  const padY = Math.min(5, Math.max(1.5, lineHeight * 0.18));
  const padX = 0.5;
  const next = {
    minX: rect.minX + padX,
    maxX: rect.maxX - padX,
    minY: rect.minY + padY,
    maxY: rect.maxY - padY,
  };
  if (next.maxX <= next.minX) {
    next.minX = rect.minX;
    next.maxX = rect.maxX;
  }
  if (next.maxY <= next.minY) {
    next.minY = rect.minY;
    next.maxY = rect.maxY;
  }
  return next;
}

function pointHitsWordBand(
  point: UnsysCanvasPoint,
  rect: UnsysCanvasRect,
  horizRadius: number,
): boolean {
  const dy = Math.max(rect.minY - point.y, 0, point.y - rect.maxY);
  const dx = Math.max(rect.minX - point.x, 0, point.x - rect.maxX);
  return dy <= 0.85 && dx <= horizRadius + 1e-6;
}

export function unsysCanvasStrokeHitsWord(
  stroke: Pick<UnsysCanvasMarkerStroke, "points" | "radius">,
  rect: UnsysCanvasRect | null | undefined,
  lineHeight: number,
  localPoints?: readonly UnsysCanvasPoint[] | null,
): boolean {
  if (!rect) return false;
  const radius = unsysCanvasMarkerWordHitRadius(stroke, lineHeight);
  const tight = insetWordRect(rect, lineHeight);
  const points = (localPoints ?? stroke.points ?? []).filter(
    (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
  );
  if (!points.length) return false;
  const hits = (point: UnsysCanvasPoint) => pointHitsWordBand(point, tight, radius);
  if (points.some(hits)) return true;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const nearest = closestPointOnSegment(
      { x: (tight.minX + tight.maxX) / 2, y: (tight.minY + tight.maxY) / 2 },
      a,
      b,
    );
    if (hits(mid) || hits(nearest)) return true;
  }
  return false;
}

function localStrokePoints(
  stroke: Pick<UnsysCanvasMarkerStroke, "points">,
  el: UnsysCanvasElement,
): UnsysCanvasPoint[] {
  const points = (stroke.points ?? []).filter(
    (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
  );
  const angle = finite(el.angle);
  if (!angle) return points;
  const origin = {
    x: finite(el.x) + finite(el.width) / 2,
    y: finite(el.y) + finite(el.height) / 2,
  };
  return points.map((point) => rotateAround(point, origin, -angle));
}

export function unsysCanvasMarkerTextExcerpt(
  el: UnsysCanvasElement,
  strokes: readonly UnsysCanvasMarkerStroke[],
): string {
  if (!strokes.length) return "";
  const boxes = unsysCanvasTextWordBoxes(el);
  if (!boxes.length) return "";
  const linePx = unsysCanvasTextLineHeightPx(el, Math.max(1, unsysCanvasRenderedTextLines(el).length));
  const marked = boxes.filter((box) =>
    strokes.some((stroke) =>
      unsysCanvasStrokeHitsWord(stroke, box.rect, linePx, localStrokePoints(stroke, el)),
    ),
  );
  if (!marked.length) return "";
  const rendered = unsysCanvasRenderedTextLines(el).join(" ").replace(/\s+/g, " ").trim();
  const shortNote = boxes.length <= 6;
  const coverage = marked.length / boxes.length;
  if (shortNote && coverage >= 0.5) return rendered;
  return phrasesFromMarkedWords(marked).join(" … ");
}

function boundsElement(bounds: UnsysCanvasRect): UnsysCanvasElement {
  return {
    id: UNSYS_CANVAS_MARKER_BOUNDS_ID,
    type: UNSYS_CANVAS_MARKER_BOUNDS_TYPE,
    x: bounds.minX,
    y: bounds.minY,
    width: Math.max(1, bounds.maxX - bounds.minX),
    height: Math.max(1, bounds.maxY - bounds.minY),
    angle: 0,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 0,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 0,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: 0,
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: true,
  };
}

export function emptyUnsysCanvasMarkerContext(): UnsysCanvasMarkerContext {
  return {
    strokes: [],
    excerpts: [],
    elements: [],
    commandElements: [],
    markedBounds: null,
  };
}

export function unsysCanvasMarkerContext(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  strokes: readonly UnsysCanvasMarkerStroke[] | null | undefined,
): UnsysCanvasMarkerContext {
  const live = (elements ?? []).filter((el) => el && !el.isDeleted);
  const ink = (strokes ?? []).filter((stroke) => (stroke.points?.length ?? 0) > 0);
  if (!ink.length) return emptyUnsysCanvasMarkerContext();
  const excerpts: string[] = [];
  const marked: UnsysCanvasElement[] = [];
  const command: UnsysCanvasElement[] = [];
  const boundTextContainerIds = new Set(
    live
      .filter((el) => el.type === "text" && typeof el.containerId === "string" && el.containerId)
      .map((el) => String(el.containerId)),
  );
  for (const el of live) {
    if (el.type === "text") {
      const excerpt = unsysCanvasMarkerTextExcerpt(el, ink);
      if (!excerpt) continue;
      excerpts.push(excerpt);
      marked.push(el);
      command.push({ ...el, text: excerpt, originalText: excerpt });
      continue;
    }
    if (boundTextContainerIds.has(el.id)) continue;
    if (unsysCanvasMarkerHitsElement(ink, el)) {
      marked.push(el);
      command.push(el);
    }
  }
  const markedBounds = unsysCanvasUnionRects([
    ...ink.map((stroke) => unsysCanvasMarkerStrokeBounds(stroke)),
    ...marked.map((el) => unsysCanvasMarkRect(el)),
  ]);
  if (markedBounds) command.push(boundsElement(markedBounds));
  return {
    strokes: ink,
    excerpts,
    elements: marked,
    commandElements: command,
    markedBounds,
  };
}

export function unsysCanvasCommandElementsFromMarker(
  live: readonly UnsysCanvasElement[] | null | undefined,
  strokes: readonly UnsysCanvasMarkerStroke[] | null | undefined,
  fallback: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasElement[] {
  const ctx = unsysCanvasMarkerContext(live, strokes);
  if (ctx.strokes.length) return ctx.commandElements;
  return [...(fallback ?? [])];
}

export function unsysCanvasSimplifyMarkerStroke(
  points: readonly UnsysCanvasPoint[],
  minGap = 1.8,
): UnsysCanvasPoint[] {
  const out: UnsysCanvasPoint[] = [];
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const last = out[out.length - 1];
    if (last && hypot2(last.x, last.y, point.x, point.y) < minGap * minGap) continue;
    out.push({ x: point.x, y: point.y });
  }
  return out;
}

function fmt(n: number): string {
  return n.toFixed(2);
}

/** Open quadratic-smoothed path. Never closes (no Z). One point is a degenerate round-cap stamp. */
export function unsysCanvasMarkerSmoothPathD(
  points: readonly UnsysCanvasPoint[],
  project?: (point: UnsysCanvasPoint) => UnsysCanvasPoint,
): string {
  const pts = (points ?? [])
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    .map((point) => (project ? project(point) : point));
  if (!pts.length) return "";
  if (pts.length === 1) {
    const p = pts[0]!;
    return `M${fmt(p.x)} ${fmt(p.y)} L${fmt(p.x)} ${fmt(p.y)}`;
  }
  if (pts.length === 2) {
    const a = pts[0]!;
    const b = pts[1]!;
    return `M${fmt(a.x)} ${fmt(a.y)} L${fmt(b.x)} ${fmt(b.y)}`;
  }
  const first = pts[0]!;
  let d = `M${fmt(first.x)} ${fmt(first.y)}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const curr = pts[i]!;
    const next = pts[i + 1]!;
    d += ` Q${fmt(curr.x)} ${fmt(curr.y)} ${fmt((curr.x + next.x) / 2)} ${fmt((curr.y + next.y) / 2)}`;
  }
  const last = pts[pts.length - 1]!;
  d += ` L${fmt(last.x)} ${fmt(last.y)}`;
  return d;
}

/** Dense overlapping stamps so a drag reads as a circular airbrush, not a polyline. */
export function unsysCanvasMarkerAirbrushStamps(
  points: readonly UnsysCanvasPoint[],
  spacing: number,
): UnsysCanvasPoint[] {
  const src = (points ?? []).filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  if (!src.length) return [];
  const gap = Math.max(0.4, finite(spacing, 4));
  const out: UnsysCanvasPoint[] = [{ x: src[0]!.x, y: src[0]!.y }];
  for (let i = 1; i < src.length; i += 1) {
    const a = out[out.length - 1]!;
    const b = src[i]!;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist / gap));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}
