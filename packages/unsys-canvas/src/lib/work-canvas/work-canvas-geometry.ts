/**
 * Axis-aligned work-canvas rectangles, including stroke points.
 */
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_OVERLAP_GAP = 16;

export type UnsysCanvasRect = { minX: number; minY: number; maxX: number; maxY: number };

export type UnsysCanvasRectSource = Pick<UnsysCanvasElement, "x" | "y" | "width" | "height"> & {
  isDeleted?: boolean;
  points?: readonly (readonly number[])[] | null;
};

export function unsysCanvasElementRect(
  el: Pick<UnsysCanvasElement, "x" | "y" | "width" | "height">,
): UnsysCanvasRect {
  return {
    minX: el.x,
    minY: el.y,
    maxX: el.x + (el.width || 0),
    maxY: el.y + (el.height || 0),
  };
}

export function unsysCanvasRectsOverlap(a: UnsysCanvasRect, b: UnsysCanvasRect, pad = 0): boolean {
  return !(
    a.maxX + pad <= b.minX ||
    b.maxX + pad <= a.minX ||
    a.maxY + pad <= b.minY ||
    b.maxY + pad <= a.minY
  );
}

/** Axis-aligned bounds. Zero-area marks (a line with no thickness) are null. */
export function unsysCanvasNormalizedRect(
  el: Pick<UnsysCanvasElement, "x" | "y" | "width" | "height"> | null | undefined,
): UnsysCanvasRect | null {
  if (!el) return null;
  const x = Number(el.x) || 0;
  const y = Number(el.y) || 0;
  const w = Number(el.width) || 0;
  const h = Number(el.height) || 0;
  const minX = Math.min(x, x + w);
  const maxX = Math.max(x, x + w);
  const minY = Math.min(y, y + h);
  const maxY = Math.max(y, y + h);
  if (!(maxX > minX) || !(maxY > minY)) return null;
  return { minX, minY, maxX, maxY };
}

/** Axis-aligned mark, including stroke points. A zero-area line still reserves a thin strip. */
export function unsysCanvasMarkRect(
  el: UnsysCanvasRectSource | null | undefined,
): UnsysCanvasRect | null {
  if (!el || el.isDeleted) return null;
  const x = Number(el.x) || 0;
  const y = Number(el.y) || 0;
  const w = Number(el.width) || 0;
  const h = Number(el.height) || 0;
  const points = Array.isArray(el.points) ? el.points : [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let hasStroke = false;
  for (const point of points) {
    if (!Array.isArray(point) || point.length < 2) continue;
    const px = x + (Number(point[0]) || 0);
    const py = y + (Number(point[1]) || 0);
    if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
    hasStroke = true;
    minX = Math.min(minX, px);
    minY = Math.min(minY, py);
    maxX = Math.max(maxX, px);
    maxY = Math.max(maxY, py);
  }
  if (!hasStroke) {
    minX = Math.min(x, x + w);
    maxX = Math.max(x, x + w);
    minY = Math.min(y, y + h);
    maxY = Math.max(y, y + h);
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
    return null;
  }
  const thickness = 8;
  if (!(maxX > minX)) {
    minX -= thickness / 2;
    maxX += thickness / 2;
  }
  if (!(maxY > minY)) {
    minY -= thickness / 2;
    maxY += thickness / 2;
  }
  return { minX, minY, maxX, maxY };
}

/** Positive-area intersection. Shared edges do not count. */
export function unsysCanvasPositiveAreaOverlap(a: UnsysCanvasRect, b: UnsysCanvasRect): boolean {
  return (
    Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0 &&
    Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 0
  );
}

export function unsysCanvasUnionRect(
  rects: readonly (UnsysCanvasRect | null | undefined)[],
): UnsysCanvasRect | null {
  let bounds: UnsysCanvasRect | null = null;
  for (const rect of rects) {
    if (!rect) continue;
    if (!bounds) {
      bounds = { ...rect };
      continue;
    }
    bounds.minX = Math.min(bounds.minX, rect.minX);
    bounds.minY = Math.min(bounds.minY, rect.minY);
    bounds.maxX = Math.max(bounds.maxX, rect.maxX);
    bounds.maxY = Math.max(bounds.maxY, rect.maxY);
  }
  return bounds;
}

function groupKeyForObstacle(
  el: UnsysCanvasRectSource & { id?: string; groupIds?: readonly string[] | null; containerId?: string | null },
): string {
  const groupId = Array.isArray(el.groupIds) ? String(el.groupIds[0] || "").trim() : "";
  if (groupId) return `g:${groupId}`;
  const containerId = typeof el.containerId === "string" ? el.containerId.trim() : "";
  if (containerId) return `c:${containerId}`;
  const id = typeof el.id === "string" ? el.id.trim() : "";
  return id ? `id:${id}` : `solo:${Math.random()}`;
}

/**
 * One obstacle rectangle per visual group (note cards, bound captions, frames).
 * Placement uses these so a new card cannot sit on top of another card's body
 * even when individual pieces would miss each other.
 */
export function unsysCanvasGroupedObstacleRects(
  elements: readonly (UnsysCanvasRectSource & {
    id?: string;
    groupIds?: readonly string[] | null;
    containerId?: string | null;
  })[],
): UnsysCanvasRect[] {
  const buckets = new Map<string, UnsysCanvasRect[]>();
  for (const el of elements) {
    if (el?.isDeleted) continue;
    const rect = unsysCanvasMarkRect(el);
    if (!rect) continue;
    const key = groupKeyForObstacle(el);
    const bucket = buckets.get(key) ?? [];
    bucket.push(rect);
    buckets.set(key, bucket);
  }
  const out: UnsysCanvasRect[] = [];
  for (const rects of buckets.values()) {
    const union = unsysCanvasUnionRect(rects);
    if (union) out.push(union);
  }
  return out;
}
