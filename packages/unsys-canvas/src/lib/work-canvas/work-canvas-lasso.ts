/**
 * Freehand lasso selection: polygon hit tests against live board marks.
 */
import {
  unsysCanvasMarkRect,
  type UnsysCanvasRect,
} from "@/lib/work-canvas/work-canvas-geometry";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export type UnsysCanvasPoint = { x: number; y: number };

export function unsysCanvasClosePolygon(
  points: readonly UnsysCanvasPoint[],
): UnsysCanvasPoint[] {
  const list = points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  if (list.length < 3) return list;
  const first = list[0]!;
  const last = list[list.length - 1]!;
  if (first.x === last.x && first.y === last.y) return list;
  return [...list, { x: first.x, y: first.y }];
}

export function unsysCanvasPointInPolygon(
  point: UnsysCanvasPoint,
  polygon: readonly UnsysCanvasPoint[],
): boolean {
  const ring = unsysCanvasClosePolygon(polygon);
  if (ring.length < 4) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i]!;
    const b = ring[j]!;
    const crosses =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || Number.EPSILON) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function orientation(a: UnsysCanvasPoint, b: UnsysCanvasPoint, c: UnsysCanvasPoint): number {
  const value = (b.y - a.y) * (c.x - b.x) - (b.x - a.x) * (c.y - b.y);
  if (Math.abs(value) < 1e-9) return 0;
  return value > 0 ? 1 : 2;
}

function onSegment(a: UnsysCanvasPoint, b: UnsysCanvasPoint, c: UnsysCanvasPoint): boolean {
  return (
    Math.min(a.x, c.x) - 1e-6 <= b.x &&
    b.x <= Math.max(a.x, c.x) + 1e-6 &&
    Math.min(a.y, c.y) - 1e-6 <= b.y &&
    b.y <= Math.max(a.y, c.y) + 1e-6
  );
}

export function unsysCanvasSegmentsIntersect(
  a1: UnsysCanvasPoint,
  a2: UnsysCanvasPoint,
  b1: UnsysCanvasPoint,
  b2: UnsysCanvasPoint,
): boolean {
  const o1 = orientation(a1, a2, b1);
  const o2 = orientation(a1, a2, b2);
  const o3 = orientation(b1, b2, a1);
  const o4 = orientation(b1, b2, a2);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a1, b1, a2)) return true;
  if (o2 === 0 && onSegment(a1, b2, a2)) return true;
  if (o3 === 0 && onSegment(b1, a1, b2)) return true;
  if (o4 === 0 && onSegment(b1, a2, b2)) return true;
  return false;
}

function pointInRect(point: UnsysCanvasPoint, rect: UnsysCanvasRect): boolean {
  return point.x >= rect.minX && point.x <= rect.maxX && point.y >= rect.minY && point.y <= rect.maxY;
}

export function unsysCanvasPolygonIntersectsRect(
  polygon: readonly UnsysCanvasPoint[],
  rect: UnsysCanvasRect,
): boolean {
  const ring = unsysCanvasClosePolygon(polygon);
  if (ring.length < 4) return false;
  const corners: UnsysCanvasPoint[] = [
    { x: rect.minX, y: rect.minY },
    { x: rect.maxX, y: rect.minY },
    { x: rect.maxX, y: rect.maxY },
    { x: rect.minX, y: rect.maxY },
  ];
  if (corners.some((corner) => unsysCanvasPointInPolygon(corner, ring))) return true;
  if (ring.some((point) => pointInRect(point, rect))) return true;
  const edges: Array<[UnsysCanvasPoint, UnsysCanvasPoint]> = [
    [corners[0]!, corners[1]!],
    [corners[1]!, corners[2]!],
    [corners[2]!, corners[3]!],
    [corners[3]!, corners[0]!],
  ];
  for (let i = 0; i < ring.length - 1; i += 1) {
    const a = ring[i]!;
    const b = ring[i + 1]!;
    for (const [c, d] of edges) {
      if (unsysCanvasSegmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

function elementStrokePoints(el: UnsysCanvasElement): UnsysCanvasPoint[] {
  const x = Number(el.x) || 0;
  const y = Number(el.y) || 0;
  const points = Array.isArray(el.points) ? el.points : [];
  const out: UnsysCanvasPoint[] = [];
  for (const point of points) {
    if (!Array.isArray(point) || point.length < 2) continue;
    const px = x + (Number(point[0]) || 0);
    const py = y + (Number(point[1]) || 0);
    if (Number.isFinite(px) && Number.isFinite(py)) out.push({ x: px, y: py });
  }
  return out;
}

export function unsysCanvasLassoHitsElement(
  polygon: readonly UnsysCanvasPoint[],
  el: UnsysCanvasElement | null | undefined,
): boolean {
  if (!el || el.isDeleted) return false;
  const rect = unsysCanvasMarkRect(el);
  if (!rect) return false;
  if (unsysCanvasPolygonIntersectsRect(polygon, rect)) return true;
  const stroke = elementStrokePoints(el);
  if (stroke.some((point) => unsysCanvasPointInPolygon(point, polygon))) return true;
  for (let i = 0; i < stroke.length - 1; i += 1) {
    const ring = unsysCanvasClosePolygon(polygon);
    for (let j = 0; j < ring.length - 1; j += 1) {
      if (unsysCanvasSegmentsIntersect(stroke[i]!, stroke[i + 1]!, ring[j]!, ring[j + 1]!)) {
        return true;
      }
    }
  }
  return false;
}

function boundTextId(el: UnsysCanvasElement): string | null {
  const bound = Array.isArray(el.boundElements) ? el.boundElements : [];
  for (const entry of bound) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as { type?: unknown; id?: unknown };
    if (typeof rec.id !== "string" || !rec.id.trim()) continue;
    if (rec.type === "text" || rec.type == null) return rec.id;
  }
  return null;
}

/** Expand a lasso hit to its group, container, and bound caption. */
export function unsysCanvasExpandLassoHits(
  elements: readonly UnsysCanvasElement[],
  hitIds: Iterable<string>,
): string[] {
  const live = elements.filter((el) => el && !el.isDeleted);
  const byId = new Map(live.map((el) => [el.id, el]));
  const selected = new Set<string>();
  const queue = [...hitIds].filter((id) => byId.has(id));
  while (queue.length) {
    const id = queue.pop()!;
    if (selected.has(id)) continue;
    selected.add(id);
    const el = byId.get(id);
    if (!el) continue;
    if (typeof el.containerId === "string" && el.containerId && byId.has(el.containerId)) {
      queue.push(el.containerId);
    }
    const boundId = boundTextId(el);
    if (boundId && byId.has(boundId)) queue.push(boundId);
    for (const groupId of el.groupIds ?? []) {
      if (!groupId) continue;
      for (const other of live) {
        if ((other.groupIds ?? []).includes(groupId)) queue.push(other.id);
      }
    }
  }
  return [...selected];
}

export function unsysCanvasLassoSelectIds(
  elements: readonly UnsysCanvasElement[],
  polygon: readonly UnsysCanvasPoint[],
  currentIds?: Iterable<string> | null,
  additive = false,
): string[] {
  const hits: string[] = [];
  for (const el of elements) {
    if (unsysCanvasLassoHitsElement(polygon, el)) hits.push(el.id);
  }
  const expanded = unsysCanvasExpandLassoHits(elements, hits);
  if (!additive) return expanded;
  const merged = new Set(currentIds ?? []);
  for (const id of expanded) merged.add(id);
  return [...merged];
}
