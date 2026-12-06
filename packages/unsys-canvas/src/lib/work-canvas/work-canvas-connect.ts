/**
 * Drop one text/reply piece onto another to ask how they relate.
 * Placement: a short note between them, with arrows from both.
 */
import {
  BOARD_INSTRUCTION_NOTE_KEY,
  UNSYS_CANVAS_END_ARROWHEAD,
  convertToExcalidrawElements,
  unsysCanvasContentBounds,
  unsysCanvasNoteLabel,
  serializeUnsysCanvasScene,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas-scene";
import {
  unsysCanvasBoxEdgePoint,
  unsysCanvasFragmentHost,
  UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY,
} from "@/lib/work-canvas/work-canvas-fragments";
import { unsysCanvasNormalizedRect } from "@/lib/work-canvas/work-canvas-geometry";
import { unsysCanvasXaiNoteElements } from "@/lib/work-canvas/work-canvas-place";
import { withUnsysCanvasAutoLayout } from "@/lib/work-canvas/work-canvas-chrome";

function connectableText(el: UnsysCanvasElement | null | undefined): string {
  if (!el || el.isDeleted) return "";
  const piece = el.customData?.[UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY];
  if (piece && typeof piece === "object" && "source" in piece) {
    const source = String((piece as { source?: unknown }).source || "").trim();
    if (source) return source;
  }
  return String(el.originalText || el.text || "")
    .replace(/\s+/g, " ")
    .trim();
}

export const UNSYS_CANVAS_CONNECT_COMMAND_ID = "connect";
export const UNSYS_CANVAS_CONNECT_PROMPT =
  "How do these two relate? Keep it short — one or two sentences.";
export const UNSYS_CANVAS_CONNECT_CUSTOM_DATA_KEY = "unsysCanvasConnect";
/** Hover this long on a target while dragging before a drop will connect. */
export const UNSYS_CANVAS_CONNECT_DWELL_MS = 480;
export const UNSYS_CANVAS_CONNECT_NOTICE =
  "Select two text or reply pieces, or drag one onto another and hover a moment (Shift skips the wait).";

export type UnsysCanvasElementOrigin = { id: string; x: number; y: number };

export function unsysCanvasConnectablePiece(el: UnsysCanvasElement | null | undefined): boolean {
  if (!el || el.isDeleted) return false;
  if (el.type === "arrow" || el.type === "line" || el.type === "freedraw" || el.type === "image") {
    return false;
  }
  if (el.customData?.[UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY]) return true;
  const note = el.customData?.[BOARD_INSTRUCTION_NOTE_KEY];
  if (note === "body" || note === "text") return true;
  if (el.type === "text" && connectableText(el)) return true;
  if (
    (el.type === "rectangle" || el.type === "diamond" || el.type === "ellipse" || el.type === "frame") &&
    connectableText(el)
  ) {
    return true;
  }
  return Array.isArray(el.boundElements)
    ? el.boundElements.some((entry) => entry && typeof entry === "object" && (entry as { type?: string }).type === "text")
    : false;
}

export function unsysCanvasConnectHost(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  source: UnsysCanvasElement,
): UnsysCanvasElement {
  return unsysCanvasFragmentHost(elements, source);
}

export function unsysCanvasConnectTargets(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasElement[] {
  const current = serializeUnsysCanvasScene(scene);
  const byId = new Map(current.elements.map((el) => [el.id, el]));
  const out: UnsysCanvasElement[] = [];
  const seen = new Set<string>();
  for (const el of selectedElements ?? []) {
    const live = byId.get(el.id) ?? el;
    if (!unsysCanvasConnectablePiece(live)) continue;
    const host = unsysCanvasConnectHost(current.elements, live);
    if (seen.has(host.id)) continue;
    seen.add(host.id);
    out.push(host);
  }
  return out;
}

function pointInRect(
  point: { x: number; y: number },
  el: UnsysCanvasElement,
): boolean {
  const rect = unsysCanvasNormalizedRect(el);
  if (!rect) return false;
  return point.x >= rect.minX && point.x <= rect.maxX && point.y >= rect.minY && point.y <= rect.maxY;
}

export function unsysCanvasConnectTargetAt(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  point: { x: number; y: number },
  excludeIds: ReadonlySet<string>,
): UnsysCanvasElement | null {
  const live = (elements ?? []).filter((el) => el && !el.isDeleted && unsysCanvasConnectablePiece(el));
  for (let i = live.length - 1; i >= 0; i -= 1) {
    const el = live[i]!;
    if (excludeIds.has(el.id)) continue;
    const host = unsysCanvasConnectHost(live, el);
    if (excludeIds.has(host.id)) continue;
    if (pointInRect(point, host) || pointInRect(point, el)) return host;
  }
  return null;
}

export function snapshotUnsysCanvasOrigins(
  elements: readonly UnsysCanvasElement[],
): UnsysCanvasElementOrigin[] {
  return elements
    .filter((el) => el && el.id)
    .map((el) => ({ id: el.id, x: Number(el.x) || 0, y: Number(el.y) || 0 }));
}

export function restoreUnsysCanvasOrigins(
  scene: UnsysCanvasScene | null | undefined,
  origins: readonly UnsysCanvasElementOrigin[] | null | undefined,
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  if (!origins?.length) return current;
  const byId = new Map(origins.map((row) => [row.id, row]));
  return {
    ...current,
    elements: current.elements.map((el) => {
      const origin = byId.get(el.id);
      if (!origin) return el;
      if (el.x === origin.x && el.y === origin.y) return el;
      return { ...el, x: origin.x, y: origin.y, version: (Number(el.version) || 1) + 1 };
    }),
  };
}

function boxOf(el: UnsysCanvasElement): { x: number; y: number; width: number; height: number } {
  const rect = unsysCanvasNormalizedRect(el);
  if (rect) {
    return {
      x: rect.minX,
      y: rect.minY,
      width: Math.max(1, rect.maxX - rect.minX),
      height: Math.max(1, rect.maxY - rect.minY),
    };
  }
  return {
    x: Number(el.x) || 0,
    y: Number(el.y) || 0,
    width: Math.max(1, Math.abs(Number(el.width) || 0)),
    height: Math.max(1, Math.abs(Number(el.height) || 0)),
  };
}

function bindArrow(
  arrow: UnsysCanvasElement,
  start: UnsysCanvasElement,
  end: UnsysCanvasElement,
): void {
  arrow.endArrowhead = UNSYS_CANVAS_END_ARROWHEAD;
  arrow.startArrowhead = null;
  arrow.startBinding = { elementId: start.id, focus: 0, gap: 4 };
  arrow.endBinding = { elementId: end.id, focus: 0, gap: 4 };
  start.boundElements = [
    ...(Array.isArray(start.boundElements) ? start.boundElements : []),
    { id: arrow.id, type: "arrow" },
  ];
  end.boundElements = [
    ...(Array.isArray(end.boundElements) ? end.boundElements : []),
    { id: arrow.id, type: "arrow" },
  ];
}

function stem(
  from: UnsysCanvasElement,
  to: UnsysCanvasElement,
  mark: Record<string, unknown>,
): UnsysCanvasElement | null {
  const a = boxOf(from);
  const b = boxOf(to);
  const fromEdge = unsysCanvasBoxEdgePoint(a, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const toEdge = unsysCanvasBoxEdgePoint(b, { x: a.x + a.width / 2, y: a.y + a.height / 2 });
  const [arrow] = convertToExcalidrawElements([
    {
      type: "arrow",
      x: fromEdge.x,
      y: fromEdge.y,
      width: toEdge.x - fromEdge.x,
      height: toEdge.y - fromEdge.y,
      points: [
        [0, 0],
        [toEdge.x - fromEdge.x, toEdge.y - fromEdge.y],
      ],
      customData: mark,
    },
  ]);
  if (!arrow) return null;
  bindArrow(arrow, from, to);
  return arrow;
}

/**
 * Place the relation note between two pieces and arrow both into it.
 */
export function placeUnsysCanvasConnectReply(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
  payload: { text?: string | null; turnId?: string | null },
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const hosts = unsysCanvasConnectTargets(current, selectedElements);
  const text = String(payload.text || "").trim();
  if (hosts.length < 2 || !text) return current;
  const a = hosts[0]!;
  const b = hosts[1]!;
  const bounds = unsysCanvasContentBounds([a, b]);
  const midX = bounds ? (bounds.minX + bounds.maxX) / 2 : (Number(a.x) + Number(b.x)) / 2;
  const midY = bounds ? (bounds.minY + bounds.maxY) / 2 : (Number(a.y) + Number(b.y)) / 2;
  const turnId = String(payload.turnId || `connect-${Date.now()}`);
  const mark = { [UNSYS_CANVAS_CONNECT_CUSTOM_DATA_KEY]: true, turnId };
  const notes = unsysCanvasXaiNoteElements({
    text,
    x: Math.round(midX - 140),
    y: Math.round(midY - 40),
    width: 280,
    label: unsysCanvasNoteLabel("connect"),
    customData: mark,
    split: true,
  });
  if (!notes.elements.length) return current;
  const noteHost =
    notes.elements.find((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body") ??
    notes.elements.find((el) => el.type === "rectangle") ??
    notes.elements[0]!;
  const aLive = current.elements.find((el) => el.id === a.id) ?? a;
  const bLive = current.elements.find((el) => el.id === b.id) ?? b;
  const aNext = { ...aLive, boundElements: Array.isArray(aLive.boundElements) ? [...aLive.boundElements] : [] };
  const bNext = { ...bLive, boundElements: Array.isArray(bLive.boundElements) ? [...bLive.boundElements] : [] };
  const arrows = [
    stem(aNext, noteHost, mark),
    stem(bNext, noteHost, mark),
  ].filter((el): el is UnsysCanvasElement => Boolean(el));
  return withUnsysCanvasAutoLayout({
    ...current,
    elements: [
      ...current.elements.map((el) => {
        if (el.id === aNext.id) return aNext;
        if (el.id === bNext.id) return bNext;
        return el;
      }),
      ...notes.elements,
      ...arrows,
    ],
  });
}
