/**
 * Frontier harness: hot marks stay full fidelity; the wake compresses into a
 * prior for the model. Opacity mapping is view-only (restored before persist).
 */
import { unsysCanvasMarkRect } from "@/lib/work-canvas/work-canvas-geometry";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_FRONTIER_HOT_MIN = 2;
export const UNSYS_CANVAS_FRONTIER_HOT_MAX = 4;
export const UNSYS_CANVAS_FRONTIER_WAKE_OPACITY = 28;
export const UNSYS_CANVAS_FRONTIER_PAUSE_MS = 1600;
export const UNSYS_CANVAS_FRONTIER_PROJECT_LABEL = "Project ahead";
export const UNSYS_CANVAS_FRONTIER_WAKE_TOGGLE_LABEL = "Wake full";
export const UNSYS_CANVAS_FRONTIER_WAKE_TOGGLE_OFF_LABEL = "Wake dim";
export const UNSYS_CANVAS_FRONTIER_CUSTOM_DATA_KEY = "unsysCanvasFrontierVector";

export type UnsysCanvasFrontierVectorKind = "limit" | "consequence" | "bridge";

export type UnsysCanvasFrontierVector = {
  id: string;
  text: string;
  kind: UnsysCanvasFrontierVectorKind;
  x: number;
  y: number;
};

export type UnsysCanvasFrontierPrior = {
  prior: string;
  frontier: string;
  hotIds: string[];
  wakeIds: string[];
};

function live(elements: readonly UnsysCanvasElement[] | null | undefined): UnsysCanvasElement[] {
  return (elements ?? []).filter((el) => el && !el.isDeleted);
}

function opacityOf(el: UnsysCanvasElement): number {
  const n = Number(el.opacity);
  return Number.isFinite(n) ? n : 100;
}

function expandGroups(
  elements: readonly UnsysCanvasElement[],
  seedIds: Iterable<string>,
): Set<string> {
  const byId = new Map(elements.map((el) => [el.id, el]));
  const ids = new Set<string>();
  for (const id of seedIds) {
    if (byId.has(id)) ids.add(id);
  }
  let grew = true;
  while (grew) {
    grew = false;
    const groups = new Set<string>();
    for (const id of ids) {
      const el = byId.get(id);
      if (!el) continue;
      for (const groupId of Array.isArray(el.groupIds) ? el.groupIds : []) {
        if (groupId) groups.add(groupId);
      }
    }
    for (const el of elements) {
      if (ids.has(el.id)) continue;
      const inGroup =
        Array.isArray(el.groupIds) && el.groupIds.some((groupId) => groups.has(groupId));
      if (inGroup) {
        ids.add(el.id);
        grew = true;
      }
    }
  }
  return ids;
}

function updatedAt(el: UnsysCanvasElement): number {
  const n = Number(el.updated);
  if (Number.isFinite(n) && n > 0) return n;
  return Number(el.version) || 0;
}

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function markLabel(el: UnsysCanvasElement): string {
  const text = String(el.originalText || el.text || "").trim();
  if (text) return clip(text, 72);
  if (el.type === "freedraw") return "stroke";
  if (el.type === "arrow") return "arrow";
  if (el.type === "line") return "line";
  return el.type || "mark";
}

/**
 * Ids of the hottest 2–4 recent edits, expanded to groups. Falls back to the
 * newest live marks when `updated` timestamps are missing.
 */
export function unsysCanvasFrontierHotIds(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  hotSize: number = UNSYS_CANVAS_FRONTIER_HOT_MAX,
): string[] {
  const items = live(elements);
  if (!items.length) return [];
  const size = Math.max(
    UNSYS_CANVAS_FRONTIER_HOT_MIN,
    Math.min(UNSYS_CANVAS_FRONTIER_HOT_MAX, Math.floor(hotSize) || UNSYS_CANVAS_FRONTIER_HOT_MAX),
  );
  const ranked = [...items].sort((a, b) => {
    const byTime = updatedAt(b) - updatedAt(a);
    if (byTime) return byTime;
    return (Number(b.version) || 0) - (Number(a.version) || 0);
  });
  const seed: string[] = [];
  for (const el of ranked) {
    if (seed.includes(el.id)) continue;
    seed.push(el.id);
    if (seed.length >= size) break;
  }
  return [...expandGroups(items, seed)];
}

/**
 * Merge a scene change into the hot list: newly added or version-bumped marks
 * become the front of the frontier (capped).
 */
export function unsysCanvasFrontierAdvanceHot(
  previous: readonly UnsysCanvasElement[] | null | undefined,
  next: readonly UnsysCanvasElement[] | null | undefined,
  previousHot: readonly string[] = [],
  hotSize: number = UNSYS_CANVAS_FRONTIER_HOT_MAX,
): string[] {
  const prevById = new Map(live(previous).map((el) => [el.id, el]));
  const items = live(next);
  const changed: string[] = [];
  for (const el of items) {
    const before = prevById.get(el.id);
    if (!before) {
      changed.push(el.id);
      continue;
    }
    if (
      (Number(el.version) || 0) !== (Number(before.version) || 0) ||
      updatedAt(el) !== updatedAt(before) ||
      String(el.originalText || el.text || "") !== String(before.originalText || before.text || "")
    ) {
      changed.push(el.id);
    }
  }
  if (!changed.length) {
    const kept = previousHot.filter((id) => items.some((el) => el.id === id));
    return kept.length ? [...expandGroups(items, kept)] : unsysCanvasFrontierHotIds(items, hotSize);
  }
  const size = Math.max(
    UNSYS_CANVAS_FRONTIER_HOT_MIN,
    Math.min(UNSYS_CANVAS_FRONTIER_HOT_MAX, Math.floor(hotSize) || UNSYS_CANVAS_FRONTIER_HOT_MAX),
  );
  const nextHot: string[] = [];
  for (const id of [...changed, ...previousHot]) {
    if (nextHot.includes(id)) continue;
    if (!items.some((el) => el.id === id)) continue;
    nextHot.push(id);
    if (nextHot.length >= size) break;
  }
  return [...expandGroups(items, nextHot)];
}

export function unsysCanvasFrontierWakeIds(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  hotIds: readonly string[],
): string[] {
  const hot = new Set(hotIds);
  return live(elements)
    .filter((el) => !hot.has(el.id))
    .map((el) => el.id);
}

export function unsysCanvasCompressFrontierPrior(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  hotIds: readonly string[],
): UnsysCanvasFrontierPrior {
  const items = live(elements);
  const hot = new Set(hotIds);
  const hotEls = items.filter((el) => hot.has(el.id));
  const wakeEls = items.filter((el) => !hot.has(el.id));
  const frontier = hotEls
    .map((el) => {
      const text = String(el.originalText || el.text || "").trim();
      return text ? clip(text, 400) : markLabel(el);
    })
    .filter(Boolean)
    .join("\n");
  const strokes = wakeEls.filter((el) => el.type === "freedraw").length;
  const notes = wakeEls
    .map((el) => {
      const text = String(el.originalText || el.text || "").trim();
      return text ? clip(text, 48) : "";
    })
    .filter(Boolean)
    .slice(0, 12);
  const priorParts = [
    wakeEls.length ? `${wakeEls.length} older marks` : "",
    strokes ? `${strokes} strokes` : "",
    notes.length ? notes.join("; ") : "",
  ].filter(Boolean);
  return {
    prior: priorParts.join(". ") || "empty wake",
    frontier: frontier || "(empty frontier)",
    hotIds: hotEls.map((el) => el.id),
    wakeIds: wakeEls.map((el) => el.id),
  };
}

export function unsysCanvasFrontierBounds(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  ids: readonly string[],
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const want = new Set(ids);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of live(elements)) {
    if (!want.has(el.id)) continue;
    const rect = unsysCanvasMarkRect(el);
    if (!rect) continue;
    minX = Math.min(minX, rect.minX);
    minY = Math.min(minY, rect.minY);
    maxX = Math.max(maxX, rect.maxX);
    maxY = Math.max(maxY, rect.maxY);
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
}

/** Scene origin just ahead of the hot cluster (to the right / slightly up). */
export function unsysCanvasFrontierAheadOrigin(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  hotIds: readonly string[],
  index = 0,
): { x: number; y: number } {
  const bounds = unsysCanvasFrontierBounds(elements, hotIds);
  if (!bounds) return { x: 80 + index * 36, y: 40 + index * 52 };
  const gap = 36;
  return {
    x: bounds.maxX + gap + index * 28,
    y: bounds.minY + index * 56,
  };
}

export function unsysCanvasCaptureFrontierOpacities(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  into: Map<string, number> = new Map(),
): Map<string, number> {
  for (const el of elements ?? []) {
    if (!el?.id || into.has(el.id)) continue;
    into.set(el.id, opacityOf(el));
  }
  return into;
}

export function unsysCanvasApplyFrontierWakeView(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  hotIds: ReadonlySet<string>,
  wakeOpacity: number = UNSYS_CANVAS_FRONTIER_WAKE_OPACITY,
): UnsysCanvasElement[] {
  const dim = Math.max(8, Math.min(80, wakeOpacity));
  return (elements ?? []).map((el) => {
    if (!el || el.isDeleted || hotIds.has(el.id)) return el;
    if (opacityOf(el) === 0) return el;
    if (opacityOf(el) === dim) return el;
    return { ...el, opacity: dim };
  });
}

export function unsysCanvasRestoreFrontierWakeView(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  opacityById: ReadonlyMap<string, number>,
): UnsysCanvasElement[] {
  return (elements ?? []).map((el) => {
    if (!el) return el;
    const original = opacityById.get(el.id);
    if (original == null || opacityOf(el) === original) return el;
    return { ...el, opacity: original };
  });
}

export function unsysCanvasFrontierWakeNeedsApply(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  hotIds: ReadonlySet<string>,
  wakeOpacity: number = UNSYS_CANVAS_FRONTIER_WAKE_OPACITY,
): boolean {
  const dim = Math.max(8, Math.min(80, wakeOpacity));
  for (const el of elements ?? []) {
    if (!el || el.isDeleted || hotIds.has(el.id) || opacityOf(el) === 0) continue;
    if (opacityOf(el) !== dim) return true;
  }
  return false;
}

const VECTOR_KINDS = new Set<UnsysCanvasFrontierVectorKind>(["limit", "consequence", "bridge"]);

function vectorKind(raw: unknown): UnsysCanvasFrontierVectorKind {
  const key = String(raw || "").trim().toLowerCase();
  if (VECTOR_KINDS.has(key as UnsysCanvasFrontierVectorKind)) return key as UnsysCanvasFrontierVectorKind;
  if (key.includes("limit")) return "limit";
  if (key.includes("bridge")) return "bridge";
  return "consequence";
}

function clipVector(text: string): string {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 2);
  return clip(lines.join(" "), 160);
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const text = String(raw || "").trim();
  if (!text) return null;
  const tryParse = (value: string) => {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* ignore */
    }
    return null;
  };
  const direct = tryParse(text);
  if (direct) return direct;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) return tryParse(text.slice(start, end + 1));
  return null;
}

/** Parse 1–2 ultra-short surprise vectors from a model reply. */
export function parseUnsysCanvasFrontierVectors(raw: string | null | undefined): {
  text: string;
  kind: UnsysCanvasFrontierVectorKind;
}[] {
  const text = String(raw || "").trim();
  if (!text) return [];
  const json = extractJsonObject(text);
  const bag = json
    ? (Array.isArray(json.vectors)
        ? json.vectors
        : Array.isArray(json.items)
          ? json.items
          : json.text
            ? [json]
            : [])
    : [];
  const fromJson: { text: string; kind: UnsysCanvasFrontierVectorKind }[] = [];
  for (const item of bag) {
    if (typeof item === "string") {
      const clipped = clipVector(item);
      if (clipped) fromJson.push({ text: clipped, kind: "consequence" });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const body = clipVector(String(rec.text || rec.vector || rec.body || rec.line || ""));
    if (!body) continue;
    fromJson.push({ text: body, kind: vectorKind(rec.kind || rec.type) });
  }
  if (fromJson.length) return fromJson.slice(0, 2);
  const lines = text
    .split(/\n+/)
    .map((line) => line.replace(/^[-*]\s+/, "").replace(/^\d+[.)]\s+/, "").trim())
    .filter((line) => line && !line.startsWith("{"))
    .slice(0, 2)
    .map((line) => ({ text: clipVector(line), kind: "consequence" as const }))
    .filter((item) => item.text);
  return lines;
}

export function unsysCanvasFrontierHit(
  scenePoint: { x: number; y: number },
  vectors: readonly UnsysCanvasFrontierVector[],
  pad = 28,
): UnsysCanvasFrontierVector | null {
  for (const vector of vectors) {
    if (
      Math.abs(scenePoint.x - vector.x) <= 220 + pad &&
      scenePoint.y >= vector.y - pad &&
      scenePoint.y <= vector.y + 72 + pad
    ) {
      return vector;
    }
  }
  return null;
}
