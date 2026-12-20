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

function wrapLine(line: string, maxWidth: number, charWidth: number): string[] {
  const width = Math.max(8, maxWidth);
  const cw = Math.max(0.5, charWidth);
  if (!line) return [""];
  if (line.length * cw <= width + 0.5) return [line];
  const words = line.split(/(\s+)/);
  const rows: string[] = [];
  let current = "";
  for (const piece of words) {
    const next = `${current}${piece}`;
    if (current && next.length * cw > width && piece.trim()) {
      rows.push(current.replace(/\s+$/g, ""));
      current = piece.replace(/^\s+/g, "");
    } else {
      current = next;
    }
  }
  if (current.trim() || !rows.length) rows.push(current.replace(/\s+$/g, ""));
  return rows.length ? rows : [line];
}

export function unsysCanvasTextWordBoxes(el: UnsysCanvasElement): UnsysCanvasTextWordBox[] {
  const raw = String(el.originalText ?? el.text ?? "");
  if (!raw.trim() || el.isDeleted) return [];
  const x = finite(el.x);
  const y = finite(el.y);
  const width = Math.max(1, finite(el.width, 1));
  const fontSize = Math.max(8, finite(el.fontSize, 20));
  const lineHeight = finite(el.lineHeight, 1.25) || 1.25;
  const linePx = fontSize * lineHeight;
  const charWidth = fontSize * 0.62;
  const sourceLines = raw.replace(/\r\n/g, "\n").split("\n");
  const rows: { text: string; y: number }[] = [];
  for (const source of sourceLines) {
    const wrapped = wrapLine(source, width, charWidth);
    for (const row of wrapped) {
      rows.push({ text: row, y: y + rows.length * linePx });
    }
  }
  const boxes: UnsysCanvasTextWordBox[] = [];
  let index = 0;
  rows.forEach((row, line) => {
    const text = row.text;
    const rowWidth = Math.max(width, Math.max(1, text.length) * charWidth);
    const unit = text.length ? rowWidth / text.length : charWidth;
    const re = /\S+/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text))) {
      const start = match.index;
      const word = match[0]!;
      const minX = x + start * unit;
      boxes.push({
        text: word,
        line,
        index,
        rect: {
          minX,
          minY: row.y,
          maxX: minX + word.length * unit,
          maxY: row.y + linePx,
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
    if (prev && word.index === prev.index + 1 && word.line === prev.line) {
      current.push(word.text);
    } else if (prev && word.index === prev.index + 1) {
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

export function unsysCanvasMarkerTextExcerpt(
  el: UnsysCanvasElement,
  strokes: readonly UnsysCanvasMarkerStroke[],
): string {
  if (!strokes.length) return "";
  const boxes = unsysCanvasTextWordBoxes(el);
  if (!boxes.length) return "";
  const marked = boxes.filter((box) =>
    strokes.some((stroke) => unsysCanvasStrokeHitsRect(stroke, box.rect)),
  );
  if (!marked.length) return "";
  const full = String(el.originalText ?? el.text ?? "").replace(/\s+/g, " ").trim();
  const shortNote = boxes.length <= 6;
  const coverage = marked.length / boxes.length;
  const textRect = unsysCanvasMarkRect(el);
  const markedUnion = unsysCanvasUnionRects(marked.map((box) => box.rect));
  const areaCovered =
    textRect && markedUnion
      ? Math.max(
          0,
          (Math.min(textRect.maxX, markedUnion.maxX) - Math.max(textRect.minX, markedUnion.minX)) *
            (Math.min(textRect.maxY, markedUnion.maxY) - Math.max(textRect.minY, markedUnion.minY)),
        ) /
        Math.max(1, (textRect.maxX - textRect.minX) * (textRect.maxY - textRect.minY))
      : 0;
  if ((shortNote && coverage >= 0.5) || coverage >= 0.72 || areaCovered >= 0.7) {
    return full;
  }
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
  for (const el of live) {
    if (el.type === "text") {
      const excerpt = unsysCanvasMarkerTextExcerpt(el, ink);
      if (!excerpt) continue;
      excerpts.push(excerpt);
      marked.push(el);
      command.push({ ...el, text: excerpt, originalText: excerpt });
      continue;
    }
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
