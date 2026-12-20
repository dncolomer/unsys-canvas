/**
 * Rich board context for Run and other built-in commands: marked excerpts
 * with enclosing text, connected/nearby marks, and a short board summary.
 */
import {
  unsysCanvasMarkRect,
  unsysCanvasRectsOverlap,
  type UnsysCanvasRect,
} from "@/lib/work-canvas/work-canvas-geometry";
import {
  unsysCanvasMarkerContext,
  type UnsysCanvasMarkerStroke,
} from "@/lib/work-canvas/work-canvas-marker";
import type { UnsysCanvasElement, UnsysCanvasScene } from "@/lib/work-canvas/work-canvas-scene";

export type UnsysCanvasContextElementLite = {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  containerId?: string;
  startId?: string;
  endId?: string;
};

const NEARBY_PAD = 280;
const NEARBY_MAX = 12;
const CONNECTED_MAX = 24;
const SUMMARY_TEXT_MAX = 5;
const SNIPPET = 96;

export type UnsysCanvasMarkedExcerpt = {
  elementId: string;
  excerpt: string;
  enclosingText: string;
};

export type UnsysCanvasRichCommandContext = {
  markedExcerpts: UnsysCanvasMarkedExcerpt[];
  connectedElements: UnsysCanvasContextElementLite[];
  nearbyElements: UnsysCanvasContextElementLite[];
  boardSummary: string;
  intent: string;
};

function liveElements(scene: UnsysCanvasScene | null | undefined): UnsysCanvasElement[] {
  return (scene?.elements ?? []).filter((el) => el && !el.isDeleted && el.type !== "cursor");
}

function bindingId(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && "elementId" in value) {
    return String((value as { elementId?: unknown }).elementId || "").trim();
  }
  return "";
}

function elementIdsOf(elements: readonly UnsysCanvasElement[]): Set<string> {
  return new Set(elements.map((el) => el.id).filter(Boolean));
}

function compactEl(el: UnsysCanvasElement): UnsysCanvasContextElementLite | null {
  const id = String(el.id || "").trim();
  const type = String(el.type || "").trim();
  if (!id || !type) return null;
  const rec = el as Record<string, unknown>;
  const text = String(el.originalText || el.text || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2_000);
  const startId = bindingId(rec.startId) || bindingId(rec.startBinding);
  const endId = bindingId(rec.endId) || bindingId(rec.endBinding);
  const containerId = typeof rec.containerId === "string" ? rec.containerId.trim() : "";
  const compact: UnsysCanvasContextElementLite = {
    id,
    type,
    x: Number(el.x) || 0,
    y: Number(el.y) || 0,
  };
  if (el.width != null) compact.width = Number(el.width) || 0;
  if (el.height != null) compact.height = Number(el.height) || 0;
  if (text) compact.text = text;
  if (containerId) compact.containerId = containerId;
  if (startId) compact.startId = startId;
  if (endId) compact.endId = endId;
  return compact;
}

function compactMany(
  elements: readonly UnsysCanvasElement[],
  max: number,
): UnsysCanvasContextElementLite[] {
  const out: UnsysCanvasContextElementLite[] = [];
  for (const el of elements) {
    const compact = compactEl(el);
    if (!compact) continue;
    out.push(compact);
    if (out.length >= max) break;
  }
  return out;
}

function unionRects(rects: readonly UnsysCanvasRect[]): UnsysCanvasRect | null {
  if (!rects.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const rect of rects) {
    minX = Math.min(minX, rect.minX);
    minY = Math.min(minY, rect.minY);
    maxX = Math.max(maxX, rect.maxX);
    maxY = Math.max(maxY, rect.maxY);
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
}

function inflate(rect: UnsysCanvasRect, pad: number): UnsysCanvasRect {
  return {
    minX: rect.minX - pad,
    minY: rect.minY - pad,
    maxX: rect.maxX + pad,
    maxY: rect.maxY + pad,
  };
}

function connectedToSelection(
  live: readonly UnsysCanvasElement[],
  selectedIds: Set<string>,
): UnsysCanvasElement[] {
  const related = new Set<string>();
  const byId = new Map(live.map((el) => [el.id, el]));
  const add = (id: string) => {
    if (!id || selectedIds.has(id)) return;
    related.add(id);
  };
  for (const el of live) {
    const rec = el as Record<string, unknown>;
    const start = bindingId(rec.startId) || bindingId(rec.startBinding);
    const end = bindingId(rec.endId) || bindingId(rec.endBinding);
    const container = typeof rec.containerId === "string" ? rec.containerId : "";
    if (selectedIds.has(el.id)) {
      add(start);
      add(end);
      add(container);
      const bound = Array.isArray(rec.boundElements) ? rec.boundElements : [];
      for (const item of bound) {
        if (item && typeof item === "object" && "id" in item) add(String(item.id || ""));
      }
    }
    if (start && selectedIds.has(start)) {
      add(el.id);
      add(end);
    }
    if (end && selectedIds.has(end)) {
      add(el.id);
      add(start);
    }
    if (container && selectedIds.has(container)) add(el.id);
  }
  return [...related].map((id) => byId.get(id)).filter((el): el is UnsysCanvasElement => Boolean(el));
}

function nearbyToSelection(
  live: readonly UnsysCanvasElement[],
  selected: readonly UnsysCanvasElement[],
  skip: Set<string>,
): UnsysCanvasElement[] {
  const bounds = unionRects(
    selected.map((el) => unsysCanvasMarkRect(el)).filter((rect): rect is UnsysCanvasRect => Boolean(rect)),
  );
  if (!bounds) return [];
  const area = inflate(bounds, NEARBY_PAD);
  const out: UnsysCanvasElement[] = [];
  for (const el of live) {
    if (skip.has(el.id)) continue;
    const rect = unsysCanvasMarkRect(el);
    if (!rect || !unsysCanvasRectsOverlap(rect, area)) continue;
    out.push(el);
    if (out.length >= NEARBY_MAX) break;
  }
  return out;
}

function summarizeBoard(live: readonly UnsysCanvasElement[]): string {
  if (!live.length) return "The board is empty.";
  const counts = new Map<string, number>();
  const snippets: string[] = [];
  for (const el of live) {
    counts.set(el.type, (counts.get(el.type) ?? 0) + 1);
    if (snippets.length >= SUMMARY_TEXT_MAX) continue;
    const text = String(el.originalText || el.text || "")
      .replace(/\s+/g, " ")
      .trim();
    if (text) snippets.push(text.slice(0, SNIPPET));
  }
  const mix = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([type, n]) => `${n} ${type}`)
    .join(", ");
  const sample = snippets.length ? ` Notable text: ${snippets.map((item) => JSON.stringify(item)).join("; ")}.` : "";
  return `${live.length} live marks (${mix}).${sample}`;
}

export function unsysCanvasCommandIntent(commandId: string): string {
  if (commandId === "draw") {
    return [
      "Execute the learner's spatial request.",
      "The marked words, selected marks, arrows, labels, and nearby notes are one job.",
      "Carry the work out now: compute, draw, tabulate, or produce the artifact they asked for.",
      "Do not describe the request back. Produce the result.",
    ].join(" ");
  }
  return "Use the marked, selected, connected, and nearby board marks as the full context for this command.";
}

export function assembleUnsysCanvasRichCommandContext(input: {
  commandId: string;
  scene: UnsysCanvasScene | null | undefined;
  selectedElements?: readonly UnsysCanvasElement[] | null;
  markerStrokes?: readonly UnsysCanvasMarkerStroke[] | null;
}): UnsysCanvasRichCommandContext {
  const live = liveElements(input.scene);
  const marker = unsysCanvasMarkerContext(live, input.markerStrokes);
  const selected = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const focus = marker.elements.length ? marker.elements : selected;
  const focusIds = elementIdsOf(focus.length ? focus : selected);
  const markedExcerpts: UnsysCanvasMarkedExcerpt[] = [];
  for (let i = 0; i < marker.elements.length; i += 1) {
    const el = marker.elements[i]!;
    if (el.type !== "text") continue;
    const excerpt = String(marker.excerpts[i] || "").trim();
    if (!excerpt) continue;
    const enclosingText = String(el.originalText || el.text || "")
      .replace(/\s+/g, " ")
      .trim();
    markedExcerpts.push({
      elementId: el.id,
      excerpt,
      enclosingText,
    });
  }
  const connected = connectedToSelection(live, focusIds);
  const skip = new Set([...focusIds, ...connected.map((el) => el.id)]);
  const nearby = nearbyToSelection(live, focus.length ? focus : selected, skip);
  return {
    markedExcerpts,
    connectedElements: compactMany(connected, CONNECTED_MAX),
    nearbyElements: compactMany(nearby, NEARBY_MAX),
    boardSummary: summarizeBoard(live),
    intent: unsysCanvasCommandIntent(input.commandId),
  };
}

export function formatUnsysCanvasRichCommandContext(input: {
  intent?: string | null;
  markedExcerpts?: readonly UnsysCanvasMarkedExcerpt[] | null;
  connectedElements?: readonly UnsysCanvasContextElementLite[] | null;
  nearbyElements?: readonly UnsysCanvasContextElementLite[] | null;
  boardSummary?: string | null;
}): string {
  const lines: string[] = [];
  const intent = String(input.intent || "").trim();
  if (intent) {
    lines.push("Intent:");
    lines.push(intent);
  }
  const excerpts = input.markedExcerpts ?? [];
  if (excerpts.length) {
    lines.push("");
    lines.push("Marked excerpts (keep the enclosing sentence so surrounding meaning is not lost):");
    for (const item of excerpts) {
      lines.push(
        `- excerpt=${JSON.stringify(item.excerpt)} enclosing=${JSON.stringify(item.enclosingText)} id=${item.elementId}`,
      );
    }
  }
  const list = (title: string, elements: readonly UnsysCanvasContextElementLite[] | null | undefined) => {
    const live = elements ?? [];
    if (!live.length) return;
    lines.push("");
    lines.push(`${title}:`);
    for (const el of live) {
      const text = el.text ? ` text=${JSON.stringify(el.text)}` : "";
      const rel = [el.startId ? `from=${el.startId}` : "", el.endId ? `to=${el.endId}` : ""]
        .filter(Boolean)
        .join(" ");
      lines.push(`- id=${el.id} type=${el.type}${rel ? ` ${rel}` : ""}${text}`);
    }
  };
  list("Connected marks (arrows, bindings, labels)", input.connectedElements);
  list("Nearby board marks", input.nearbyElements);
  const summary = String(input.boardSummary || "").trim();
  if (summary) {
    lines.push("");
    lines.push("Broader board:");
    lines.push(summary);
  }
  return lines.join("\n").trim();
}
