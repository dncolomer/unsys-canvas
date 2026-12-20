/**
 * Work canvas placement: apply, merge, settle, overlap, origins.
 */
import { stripLearnerFacingWrappers } from "@/lib/session-format-wrapper";
import {
  UNSYS_CANVAS_OVERLAP_GAP,
  unsysCanvasMarkRect,
  unsysCanvasPositiveAreaOverlap,
  unsysCanvasRectsOverlap,
  type UnsysCanvasRect,
  type UnsysCanvasRectSource,
} from "@/lib/work-canvas/work-canvas-geometry";
import {
  BOARD_INSTRUCTION_NOTE_HEADER_HEIGHT,
  BOARD_INSTRUCTION_NOTE_KEY,
  BOARD_INSTRUCTION_NOTE_LABEL,
  DEFAULT_DIMENSION,
  UNSYS_CANVAS_CHAPTER_SEED_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_CANVAS_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_LOADING_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_LOADING_TEXT,
  UNSYS_CANVAS_NOTE_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_TEXT_BOX_WIDTH,
  TEXT_ORIGIN_X,
  TEXT_ORIGIN_Y,
  boardInstructionNoteElements,
  convertToExcalidrawElements,
  unsysCanvasHasChapterSeed,
  unsysCanvasContentBounds,
  unsysCanvasFiniteOrigin,
  unsysCanvasXaiShapeType,
  unsysCanvasXaiTextWidth,
  nextXaiTextOrigin,
  normalizeExtraSkeletons,
  serializeUnsysCanvasScene,
  wrapUnsysCanvasText,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
  type UnsysCanvasSkeleton,
  type UnsysCanvasCanvasTurnPayload,
} from "@/lib/work-canvas/work-canvas-scene";
import {
  UNSYS_CANVAS_LOADING_BOX_HEIGHT,
  UNSYS_CANVAS_LOADING_BOX_WIDTH,
  UNSYS_CANVAS_LOADING_CLEARANCE,
  UNSYS_CANVAS_LOADING_GAP,
  isUnsysCanvasLoadingElement,
  withUnsysCanvasAutoLayout,
} from "@/lib/work-canvas/work-canvas-chrome";
import {
  unsysCanvasReplyIsCanvasJson,
  parseUnsysCanvasCanvasTurn,
} from "@/lib/work-canvas/work-canvas-xai-parse";
import { unsysCanvasReplyPieces } from "@/lib/work-canvas/work-canvas-fragments";

/** Rectangle host for an XAI/harness caption, or the caption itself when unbound. */
export function unsysCanvasHostForCaption(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  caption: string,
): UnsysCanvasElement | undefined {
  const live = elements ?? [];
  const text = live.find((el) => (el.originalText || el.text) === caption);
  if (!text) return undefined;
  if (typeof text.containerId === "string" && text.containerId) {
    return live.find((el) => el.id === text.containerId) ?? text;
  }
  if (text.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "text") {
    const groupId = Array.isArray(text.groupIds) ? text.groupIds[0] : null;
    if (groupId) {
      const body = live.find(
        (el) =>
          el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body" &&
          Array.isArray(el.groupIds) &&
          el.groupIds.includes(groupId),
      );
      if (body) return body;
    }
  }
  return text;
}

export function isUnsysCanvasNoteElement(el: UnsysCanvasElement | null | undefined): boolean {
  return Boolean(el?.customData?.[UNSYS_CANVAS_NOTE_CUSTOM_DATA_KEY]);
}

/** Same Work card as the chapter seed: header bar, body bar, bound copy in each. */
export function unsysCanvasXaiNoteElements(input: {
  text: string;
  x: number;
  y: number;
  width?: number | null;
  label?: string | null;
  customData?: Record<string, unknown> | null;
  /** Long replies become one piece per paragraph / list item / math line. */
  split?: boolean;
}): { elements: UnsysCanvasElement[]; width: number; height: number } {
  const text = String(input.text || "").trim();
  if (!text) return { elements: [], width: 0, height: 0 };
  const pieces = input.split ? unsysCanvasReplyPieces(text) : [];
  const customData = {
    [UNSYS_CANVAS_NOTE_CUSTOM_DATA_KEY]: true,
    ...(input.customData ?? {}),
  };
  return boardInstructionNoteElements({
    text,
    x: input.x,
    y: input.y,
    label: input.label,
    textWidth: unsysCanvasXaiTextWidth(input.width) ?? UNSYS_CANVAS_TEXT_BOX_WIDTH,
    textCustomData: customData,
    bodyCustomData: customData,
    pieces: pieces.length >= 2 ? pieces : null,
  });
}

/** @deprecated Use unsysCanvasXaiNoteElements. Kept for existing imports. */
export function unsysCanvasXaiNoteSkeletons(input: {
  text: string;
  x: number;
  y: number;
  width?: number | null;
  customData?: Record<string, unknown> | null;
}): UnsysCanvasSkeleton[] {
  return unsysCanvasXaiNoteElements(input).elements as UnsysCanvasSkeleton[];
}

function unsysCanvasExtraNoteCaption(item: UnsysCanvasSkeleton): string {
  const type = unsysCanvasXaiShapeType(item.type);
  if (type !== "text" && type !== "rectangle") return "";
  return String(item.label?.text || item.text || "").trim();
}

export function acknowledgeUnsysCanvasXaiNotes(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  selectedIds: Record<string, boolean> | null | undefined,
): { elements: UnsysCanvasElement[]; changed: boolean } {
  const live = [...(elements ?? [])];
  const selected = new Set(
    Object.entries(selectedIds ?? {})
      .filter(([, on]) => on)
      .map(([id]) => id),
  );
  if (!selected.size) return { elements: live, changed: false };
  const byId = new Map(live.map((el) => [el.id, el]));
  const noteIds = new Set<string>();
  for (const id of selected) {
    const el = byId.get(id);
    if (!el) continue;
    if (isUnsysCanvasNoteElement(el)) {
      const groupId = Array.isArray(el.groupIds) ? el.groupIds[0] : null;
      if (groupId) {
        for (const other of live) {
          if (
            other.type !== "text" &&
            Array.isArray(other.groupIds) &&
            other.groupIds.includes(groupId) &&
            isUnsysCanvasNoteElement(other)
          ) {
            noteIds.add(other.id);
          }
        }
      }
      if (el.type !== "text") noteIds.add(el.id);
      continue;
    }
    if (typeof el.containerId === "string" && el.containerId) {
      const host = byId.get(el.containerId);
      if (host && isUnsysCanvasNoteElement(host)) noteIds.add(host.id);
    }
  }
  if (!noteIds.size) return { elements: live, changed: false };
  let changed = false;
  const next = live.map((el) => {
    if (!noteIds.has(el.id) || el.customData?.unsysCanvasNoteAcknowledged) return el;
    changed = true;
    return {
      ...el,
      strokeStyle: "solid",
      version: (Number(el.version) || 1) + 1,
      customData: { ...(el.customData ?? {}), unsysCanvasNoteAcknowledged: true },
    };
  });
  return { elements: next, changed };
}

export type UnsysCanvasPlaceTurnOptions = {
  /** Tried when the model origin is missing or its real footprint overlaps. */
  origin?: { x?: number; y?: number } | null;
  /** In-flight drops that are not scene elements yet (loading-square slots). */
  reserved?: readonly { x: number; y: number }[] | null;
  /** Delete these ids (and bound captions) before placing. */
  replaceIds?: readonly string[] | null;
};

export type UnsysCanvasPlacementOptions = {
  fallbackOrigin?: { x?: number; y?: number } | null;
  reserved?: readonly { x: number; y: number }[] | null;
};

function stripUnsysCanvasReplaceIds(
  current: UnsysCanvasScene,
  replaceIds?: readonly string[] | null,
): UnsysCanvasScene {
  const remove = new Set((replaceIds ?? []).map((id) => String(id || "")).filter(Boolean));
  if (!remove.size) return current;
  for (const el of current.elements) {
    if (typeof el.containerId === "string" && el.containerId && remove.has(el.containerId)) {
      remove.add(el.id);
    }
  }
  return {
    ...current,
    elements: current.elements.filter((el) => !remove.has(el.id)),
    appState: {
      ...current.appState,
      selectedElementIds: {},
    },
  };
}

/** Skeleton → customData → settle. Wrappers only choose placement options. */
export function placeTurn(
  scene: UnsysCanvasScene | null | undefined,
  payload: UnsysCanvasCanvasTurnPayload,
  options?: UnsysCanvasPlaceTurnOptions | null,
): UnsysCanvasScene {
  const original = serializeUnsysCanvasScene(scene);
  let text = stripLearnerFacingWrappers(String(payload.text || "").trim());
  let extra = normalizeExtraSkeletons(payload.elements);
  let originInput = payload.origin;
  if (unsysCanvasReplyIsCanvasJson(text)) {
    const parsed = parseUnsysCanvasCanvasTurn(text);
    text = stripLearnerFacingWrappers(String(parsed.text || "").trim());
    if (extra.length === 0) extra = normalizeExtraSkeletons(parsed.elements);
    if (!unsysCanvasFiniteOrigin(originInput)) originInput = parsed.origin ?? originInput;
  }
  if (!text && extra.length === 0) return original;
  const current = stripUnsysCanvasReplaceIds(original, options?.replaceIds);

  const modelOrigin = unsysCanvasFiniteOrigin(originInput);
  const fallbackOrigin = unsysCanvasFiniteOrigin(options?.origin);
  const candidates: { x: number; y: number }[] = [];
  if (modelOrigin) candidates.push(modelOrigin);
  if (
    fallbackOrigin &&
    (!modelOrigin || fallbackOrigin.x !== modelOrigin.x || fallbackOrigin.y !== modelOrigin.y)
  ) {
    candidates.push(fallbackOrigin);
  }
  if (!candidates.length) candidates.push(nextXaiTextOrigin(current.elements));

  const turnId = String(payload.turnId || `turn-${Date.now()}`);
  const noteLabel =
    String(payload.label || "").trim() || BOARD_INSTRUCTION_NOTE_LABEL;
  const customData = {
    [UNSYS_CANVAS_CANVAS_CUSTOM_DATA_KEY]: true,
    turnId,
    author: "xai",
  };
  const materialize = (origin: { x: number; y: number }): UnsysCanvasElement[] => {
    const out: UnsysCanvasElement[] = [];
    let extraY = origin.y;
    if (text) {
      const notes = unsysCanvasXaiNoteElements({
        text,
        x: origin.x,
        y: origin.y,
        width: payload.textWidth,
        label: noteLabel,
        customData,
        split: true,
      });
      out.push(...notes.elements);
      extraY = origin.y + notes.height + 16;
    }
    for (const item of extra) {
      const x = item.x == null ? origin.x : Number(item.x);
      const y = item.y == null ? extraY : Number(item.y);
      const caption = unsysCanvasExtraNoteCaption(item);
      const itemData = { ...customData, ...(item.customData ?? {}) };
      if (caption) {
        const notes = unsysCanvasXaiNoteElements({
          text: caption,
          x,
          y,
          width: item.width,
          label: noteLabel,
          customData: itemData,
          split: true,
        });
        out.push(...notes.elements);
        extraY = y + notes.height + 16;
        continue;
      }
      const converted = convertToExcalidrawElements([
        {
          ...item,
          x,
          y,
          customData: itemData,
        },
      ]);
      out.push(...converted);
      extraY = y + (Number(item.height) || Number(converted[0]?.height) || DEFAULT_DIMENSION) + 16;
    }
    return out;
  };

  const obstacles = unsysCanvasPlacementObstacles(current.elements, options?.reserved);
  let incoming: UnsysCanvasElement[] | null = null;
  for (const origin of candidates) {
    const built = separateUnsysCanvasGroupOverlaps(materialize(origin));
    if (!unsysCanvasIncomingOverlapsObstacles(built, obstacles)) {
      incoming = built;
      break;
    }
  }
  if (!incoming) {
    incoming = settleUnsysCanvasIncoming(materialize(candidates[0]!), obstacles);
  }
  return withUnsysCanvasAutoLayout({
    elements: [...current.elements, ...incoming],
    appState: current.appState,
    files: current.files,
  });
}

export function applyUnsysCanvasTurnToWorkCanvas(
  scene: UnsysCanvasScene | null | undefined,
  payload: UnsysCanvasCanvasTurnPayload,
  options?: UnsysCanvasPlacementOptions | null,
): UnsysCanvasScene {
  return placeTurn(scene, payload, {
    origin: options?.fallbackOrigin,
    reserved: options?.reserved,
  });
}

/**
 * Chat commit. The snapshot is what the model saw. When the reply lands on
 * the focused board, place it on the live scene so marks drawn during the
 * request are obstacles, not something the reply overwrites.
 */
export function applyUnsysCanvasTurnAtCommit(input: {
  snapshot: UnsysCanvasScene | null | undefined;
  live?: UnsysCanvasScene | null;
  applyLive: boolean;
  payload: UnsysCanvasCanvasTurnPayload;
}): { scene: UnsysCanvasScene; appended: UnsysCanvasElement[] } {
  const base = serializeUnsysCanvasScene(
    input.applyLive ? (input.live ?? input.snapshot) : input.snapshot,
  );
  const scene = placeTurn(base, input.payload);
  const baseIds = new Set(base.elements.map((el) => el.id));
  return {
    scene,
    appended: scene.elements.filter((el) => !baseIds.has(el.id)),
  };
}

function unsysCanvasCollisionMembers(
  incoming: readonly UnsysCanvasElement[],
): UnsysCanvasElement[] {
  return incoming.filter((el) => !el.isDeleted);
}

function unsysCanvasObstacleRects(
  elements: readonly UnsysCanvasRectSource[],
): UnsysCanvasRect[] {
  const rects: { minX: number; minY: number; maxX: number; maxY: number }[] = [];
  for (const el of elements) {
    if (el?.isDeleted) continue;
    const rect = unsysCanvasMarkRect(el);
    if (rect) rects.push(rect);
  }
  return rects;
}

function unsysCanvasCollisionFootprint(
  incoming: readonly UnsysCanvasElement[],
): UnsysCanvasRect | null {
  let footprint: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  for (const el of unsysCanvasCollisionMembers(incoming)) {
    const rect = unsysCanvasMarkRect(el);
    if (!rect) continue;
    if (!footprint) {
      footprint = { ...rect };
      continue;
    }
    footprint.minX = Math.min(footprint.minX, rect.minX);
    footprint.minY = Math.min(footprint.minY, rect.minY);
    footprint.maxX = Math.max(footprint.maxX, rect.maxX);
    footprint.maxY = Math.max(footprint.maxY, rect.maxY);
  }
  return footprint;
}

export function unsysCanvasIncomingOverlapsObstacles(
  incoming: readonly UnsysCanvasElement[],
  obstacles: readonly UnsysCanvasRectSource[],
): boolean {
  const obstacleRects = unsysCanvasObstacleRects(obstacles);
  if (!obstacleRects.length) return false;
  const members = unsysCanvasCollisionMembers(incoming);
  for (const el of members) {
    const rect = unsysCanvasMarkRect(el);
    if (!rect) continue;
    for (const other of obstacleRects) {
      if (unsysCanvasPositiveAreaOverlap(rect, other)) return true;
    }
  }
  return false;
}

const UNSYS_CANVAS_CONNECTOR_TYPES = new Set(["arrow", "line", "freedraw"]);

function unsysCanvasUnionRects(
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

function unsysCanvasPointInsideRect(
  point: { x: number; y: number },
  rect: UnsysCanvasRect,
): boolean {
  return point.x >= rect.minX && point.x <= rect.maxX && point.y >= rect.minY && point.y <= rect.maxY;
}

function unsysCanvasShiftMark(
  el: UnsysCanvasElement,
  labels: readonly UnsysCanvasElement[],
  dx: number,
  dy: number,
): void {
  if (dx === 0 && dy === 0) return;
  el.x += dx;
  el.y += dy;
  for (const label of labels) {
    label.x += dx;
    label.y += dy;
  }
}

/**
 * Pull boxes, text, and other solids in one XAI reply off each other.
 * A caption stays inside its own shape and moves with that shape.
 * The shape's footprint includes the caption, so the next mark clears both.
 * A frame keeps the marks that started inside it and grows if they move out.
 * Arrows, lines, and freedraw may cross marks; an arrow that started on a
 * moved shape shifts with that shape.
 */
export function separateUnsysCanvasGroupOverlaps(
  incoming: readonly UnsysCanvasElement[],
): UnsysCanvasElement[] {
  const list = incoming.map((el) => ({ ...el }));
  const ids = new Set(list.map((el) => el.id));
  const labelsByContainer = new Map<string, UnsysCanvasElement[]>();
  const frames: UnsysCanvasElement[] = [];
  const connectors: UnsysCanvasElement[] = [];
  const solids: UnsysCanvasElement[] = [];
  const noteFollowers = new Map<string, UnsysCanvasElement[]>();
  const notePartIds = new Set<string>();
  const notesByGroup = new Map<string, UnsysCanvasElement[]>();
  for (const el of list) {
    if (el.isDeleted || !el.customData?.[BOARD_INSTRUCTION_NOTE_KEY]) continue;
    const groupId = Array.isArray(el.groupIds) ? String(el.groupIds[0] || "") : "";
    if (!groupId) continue;
    const bucket = notesByGroup.get(groupId) ?? [];
    bucket.push(el);
    notesByGroup.set(groupId, bucket);
  }
  for (const members of notesByGroup.values()) {
    const body =
      members.find((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body") ?? members[0];
    const others = members.filter((el) => el.id !== body.id);
    noteFollowers.set(body.id, others);
    for (const el of others) notePartIds.add(el.id);
  }
  for (const el of list) {
    if (el.isDeleted) continue;
    if (el.type === "frame") {
      frames.push(el);
      continue;
    }
    if (UNSYS_CANVAS_CONNECTOR_TYPES.has(el.type)) {
      connectors.push(el);
      continue;
    }
    const containerId = String(el.containerId || "");
    if (containerId && ids.has(containerId)) {
      const bucket = labelsByContainer.get(containerId) ?? [];
      bucket.push(el);
      labelsByContainer.set(containerId, bucket);
      continue;
    }
    if (notePartIds.has(el.id)) continue;
    solids.push(el);
  }
  for (const [bodyId, others] of noteFollowers) {
    const bucket = labelsByContainer.get(bodyId) ?? [];
    for (const el of others) {
      if (!bucket.includes(el)) bucket.push(el);
    }
    labelsByContainer.set(bodyId, bucket);
  }

  const labelsFor = (el: UnsysCanvasElement): UnsysCanvasElement[] =>
    labelsByContainer.get(el.id) ?? [];
  const unitRect = (el: UnsysCanvasElement): UnsysCanvasRect | null =>
    unsysCanvasUnionRects([
      unsysCanvasMarkRect(el),
      ...labelsFor(el).map((label) => unsysCanvasMarkRect(label)),
    ]);

  const originXY = new Map(list.map((el) => [el.id, { x: el.x, y: el.y }]));
  const originalUnit = new Map<string, UnsysCanvasRect>();
  for (const el of solids) {
    const rect = unitRect(el);
    if (rect) originalUnit.set(el.id, rect);
  }
  const originalFrame = new Map<string, UnsysCanvasRect>();
  for (const frame of frames) {
    const rect = unsysCanvasMarkRect(frame);
    if (rect) originalFrame.set(frame.id, rect);
  }

  const childOf = new Map<string, string>();
  for (const el of solids) {
    const rect = originalUnit.get(el.id);
    if (!rect) continue;
    const center = { x: (rect.minX + rect.maxX) / 2, y: (rect.minY + rect.maxY) / 2 };
    const host = frames.find((frame) => {
      const bounds = originalFrame.get(frame.id);
      return bounds ? unsysCanvasPointInsideRect(center, bounds) : false;
    });
    if (host) childOf.set(el.id, host.id);
  }
  const parentFrameIds = new Set(childOf.values());
  for (const frame of frames) {
    if (parentFrameIds.has(frame.id)) continue;
    solids.push(frame);
    const rect = unitRect(frame);
    if (rect) originalUnit.set(frame.id, rect);
  }

  const gap = UNSYS_CANVAS_OVERLAP_GAP;
  const pack = (
    items: readonly UnsysCanvasElement[],
    extra: readonly UnsysCanvasRect[],
  ) => {
    const placed: UnsysCanvasRect[] = extra.map((rect) => ({ ...rect }));
    const ordered = [...items].sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
    for (const el of ordered) {
      const labels = labelsFor(el);
      for (let guard = 0; guard < 64; guard += 1) {
        const rect = unitRect(el);
        if (!rect) break;
        const hit = placed.find((other) => unsysCanvasRectsOverlap(rect, other, gap));
        if (!hit) {
          placed.push(rect);
          break;
        }
        const dy = Math.max(gap, hit.maxY + gap - rect.minY);
        unsysCanvasShiftMark(el, labels, 0, dy);
      }
    }
  };

  pack(solids, []);

  for (const frame of frames) {
    if (!parentFrameIds.has(frame.id)) continue;
    const kids = solids.filter((el) => childOf.get(el.id) === frame.id);
    const union = unsysCanvasUnionRects(kids.map((kid) => unitRect(kid)));
    const current = unsysCanvasMarkRect(frame);
    if (!union || !current) continue;
    const minX = Math.min(current.minX, union.minX - gap);
    const minY = Math.min(current.minY, union.minY - gap);
    const maxX = Math.max(current.maxX, union.maxX + gap);
    const maxY = Math.max(current.maxY, union.maxY + gap);
    frame.x = minX;
    frame.y = minY;
    frame.width = maxX - minX;
    frame.height = maxY - minY;
  }

  const childRects = solids
    .filter((el) => childOf.has(el.id))
    .map((el) => unitRect(el))
    .filter((rect): rect is UnsysCanvasRect => Boolean(rect));
  const frameRects = frames
    .filter((frame) => parentFrameIds.has(frame.id))
    .map((frame) => unitRect(frame))
    .filter((rect): rect is UnsysCanvasRect => Boolean(rect));
  pack(
    solids.filter((el) => !childOf.has(el.id)),
    [...childRects, ...frameRects],
  );

  for (const el of connectors) {
    const start = originXY.get(el.id);
    if (!start) continue;
    const host = solids.find((solid) => {
      const rect = originalUnit.get(solid.id);
      return rect ? unsysCanvasPointInsideRect(start, rect) : false;
    });
    const origin = host ? originXY.get(host.id) : null;
    if (!host || !origin) continue;
    unsysCanvasShiftMark(el, [], host.x - origin.x, host.y - origin.y);
  }

  return list;
}

function translateUnsysCanvasElements(
  elements: readonly UnsysCanvasElement[],
  dx: number,
  dy: number,
): UnsysCanvasElement[] {
  if (dx === 0 && dy === 0) return elements.slice();
  return elements.map((el) => ({ ...el, x: el.x + dx, y: el.y + dy }));
}

type UnsysCanvasBox = { x: number; y: number; width: number; height: number; isDeleted?: boolean };

/** How far placement will walk before it drops a mark off the current cluster. */
const UNSYS_CANVAS_PLACEMENT_RINGS = 28;
const UNSYS_CANVAS_PLACEMENT_STEPS = 64;

function unsysCanvasUnionRect(rects: readonly UnsysCanvasRect[]): UnsysCanvasRect | null {
  let bounds: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  for (const rect of rects) {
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

function unsysCanvasBoxMisses(
  slot: { x: number; y: number },
  boxW: number,
  boxH: number,
  obstacles: readonly UnsysCanvasRect[],
  pad = 0,
): boolean {
  const box = {
    minX: slot.x,
    minY: slot.y,
    maxX: slot.x + boxW,
    maxY: slot.y + boxH,
  };
  return !obstacles.some((rect) => unsysCanvasRectsOverlap(box, rect, pad));
}

const NOTE_BODY_PAD_X = 14;
const NOTE_BODY_PAD_Y = 12;

/** Pixel size of a Work note for the given copy, including header and wrap. */
export function unsysCanvasEstimateNoteSize(
  text: string,
  textWidth = UNSYS_CANVAS_TEXT_BOX_WIDTH,
): { width: number; height: number } {
  const wrapped = wrapUnsysCanvasText(String(text || " "), textWidth);
  return {
    width: wrapped.width + NOTE_BODY_PAD_X * 2,
    height: BOARD_INSTRUCTION_NOTE_HEADER_HEIGHT + NOTE_BODY_PAD_Y + wrapped.height + NOTE_BODY_PAD_Y,
  };
}

export function unsysCanvasPaddedObstacleRects(
  elements: readonly UnsysCanvasRectSource[] | null | undefined,
  pad = UNSYS_CANVAS_OVERLAP_GAP,
): UnsysCanvasRect[] {
  const extra = Math.max(0, pad);
  return unsysCanvasObstacleRects(elements ?? []).map((rect) => ({
    minX: rect.minX - extra,
    minY: rect.minY - extra,
    maxX: rect.maxX + extra,
    maxY: rect.maxY + extra,
  }));
}

function unsysCanvasRectFromBox(
  slot: { x: number; y: number },
  boxW: number,
  boxH: number,
): UnsysCanvasRect {
  return {
    minX: slot.x,
    minY: slot.y,
    maxX: slot.x + boxW,
    maxY: slot.y + boxH,
  };
}

function unsysCanvasAnchorCandidates(input: {
  anchor: UnsysCanvasRect;
  boxW: number;
  boxH: number;
  gap: number;
  rings: number;
}): { x: number; y: number; bias: number }[] {
  const { anchor, boxW, boxH, gap, rings } = input;
  const step = Math.max(gap, 28);
  const out: { x: number; y: number; bias: number }[] = [];
  const push = (x: number, y: number, bias: number) => {
    out.push({ x, y, bias });
  };
  for (let ring = 0; ring < rings; ring += 1) {
    const xRight = anchor.maxX + gap + ring * step;
    const xLeft = anchor.minX - boxW - gap - ring * step;
    const yBelow = anchor.maxY + gap + ring * step;
    const yAbove = anchor.minY - boxH - gap - ring * step;
    const yAlign = anchor.minY;
    const yMid = (anchor.minY + anchor.maxY) / 2 - boxH / 2;
    const xAlign = anchor.minX;
    const xMid = (anchor.minX + anchor.maxX) / 2 - boxW / 2;
    const rightBias = ring * 400;
    const belowBias = 20 + ring * 12;
    push(xRight, yAlign, rightBias);
    push(xRight, yMid, rightBias + 8);
    push(xRight, yBelow - gap, rightBias + 16);
    push(xAlign, yBelow, belowBias);
    push(xMid, yBelow, belowBias + 4);
    push(xAlign, yAbove, 80 + ring * 400);
    push(xMid, yAbove, 84 + ring * 400);
    push(xLeft, yAlign, 120 + ring * 400);
    push(xLeft, yMid, 126 + ring * 400);
    for (let k = 1; k <= 6; k += 1) {
      push(xRight, yAlign + k * step, rightBias + 12 + k);
      push(xAlign + k * step, yBelow, belowBias + 8 + k);
      push(xAlign + k * step, yAbove, 90 + ring * 400 + k);
      push(xLeft, yAlign + k * step, 130 + ring * 400 + k);
    }
  }
  return out;
}

/**
 * Collision-aware slot search. Prefers right of the anchor, then below, then
 * above/left, then expanding rings. Scores closeness to the anchor and viewport.
 */
export function unsysCanvasFindClearOrigin(input: {
  box: { width: number; height: number };
  obstacles?: readonly UnsysCanvasRectSource[] | null;
  obstacleRects?: readonly UnsysCanvasRect[] | null;
  anchor?: UnsysCanvasRect | null;
  viewportCenter?: { x: number; y: number } | null;
  gap?: number;
}): { x: number; y: number } {
  const boxW = Math.max(1, Number(input.box.width) || 1);
  const boxH = Math.max(1, Number(input.box.height) || 1);
  const gap = Number(input.gap) > 0 ? Number(input.gap) : UNSYS_CANVAS_LOADING_GAP;
  const obstacles = input.obstacleRects?.length
    ? [...input.obstacleRects]
    : unsysCanvasPaddedObstacleRects(input.obstacles, 0);
  const bounds = unsysCanvasUnionRect(obstacles) ?? input.anchor ?? null;
  const anchor = input.anchor ?? bounds;
  if (!anchor) return { x: TEXT_ORIGIN_X, y: TEXT_ORIGIN_Y };
  const viewport = input.viewportCenter;
  const candidates = unsysCanvasAnchorCandidates({
    anchor,
    boxW,
    boxH,
    gap,
    rings: UNSYS_CANVAS_PLACEMENT_RINGS,
  });
  let best: { x: number; y: number; score: number } | null = null;
  const ax = (anchor.minX + anchor.maxX) / 2;
  const ay = (anchor.minY + anchor.maxY) / 2;
  for (const slot of candidates) {
    if (!unsysCanvasBoxMisses(slot, boxW, boxH, obstacles, gap)) continue;
    const cx = slot.x + boxW / 2;
    const cy = slot.y + boxH / 2;
    const distAnchor = Math.hypot(cx - ax, cy - ay);
    const distView =
      viewport && Number.isFinite(viewport.x) && Number.isFinite(viewport.y)
        ? Math.hypot(cx - viewport.x, cy - viewport.y)
        : 0;
    const score = slot.bias * 1000 + distAnchor + distView * 0.2;
    if (!best || score < best.score) best = { x: slot.x, y: slot.y, score };
  }
  if (best) return { x: Math.round(best.x), y: Math.round(best.y) };
  return unsysCanvasFirstClearSlot({ obstacles, boxW, boxH, gap });
}

/**
 * Place several cards as a vertical stack (or wrapping grid) with no overlaps
 * against existing marks or each other.
 */
export function unsysCanvasPlaceCardStack(input: {
  boxes: readonly { width: number; height: number }[];
  obstacles?: readonly UnsysCanvasRectSource[] | null;
  obstacleRects?: readonly UnsysCanvasRect[] | null;
  anchor?: UnsysCanvasRect | null;
  viewportCenter?: { x: number; y: number } | null;
  gap?: number;
}): { x: number; y: number }[] {
  const gap = Number(input.gap) > 0 ? Number(input.gap) : UNSYS_CANVAS_OVERLAP_GAP;
  const boxes = input.boxes.map((box) => ({
    width: Math.max(1, Number(box.width) || 1),
    height: Math.max(1, Number(box.height) || 1),
  }));
  if (!boxes.length) return [];
  const liveObstacles = [
    ...(input.obstacleRects ?? unsysCanvasPaddedObstacleRects(input.obstacles, 0)),
  ];
  const colWidth = Math.max(...boxes.map((box) => box.width));
  const stackHeight =
    boxes.reduce((sum, box) => sum + box.height, 0) + gap * Math.max(0, boxes.length - 1);
  const origin = unsysCanvasFindClearOrigin({
    box: { width: colWidth, height: stackHeight },
    obstacleRects: liveObstacles,
    obstacles: input.obstacles,
    anchor: input.anchor,
    viewportCenter: input.viewportCenter,
    gap,
  });
  const origins: { x: number; y: number }[] = [];
  let y = origin.y;
  for (const box of boxes) {
    let slot = { x: origin.x, y };
    if (!unsysCanvasBoxMisses(slot, box.width, box.height, liveObstacles, gap)) {
      slot = unsysCanvasFindClearOrigin({
        box,
        obstacleRects: liveObstacles,
        anchor: input.anchor ?? {
          minX: origin.x,
          minY: origin.y,
          maxX: origin.x + colWidth,
          maxY: y,
        },
        viewportCenter: input.viewportCenter,
        gap,
      });
    }
    origins.push({ x: Math.round(slot.x), y: Math.round(slot.y) });
    liveObstacles.push(unsysCanvasRectFromBox(slot, box.width, box.height));
    y = slot.y + box.height + gap;
  }
  return origins;
}

/**
 * A free top-left even when it sits outside the visible board.
 * Walks below, then to the right, then left, then above the obstacle union.
 */
function unsysCanvasFirstClearSlot(input: {
  obstacles: readonly UnsysCanvasRect[];
  boxW: number;
  boxH: number;
  gap: number;
}): { x: number; y: number } {
  const bounds = unsysCanvasUnionRect(input.obstacles);
  const boxW = Math.max(1, input.boxW);
  const boxH = Math.max(1, input.boxH);
  const gap = input.gap > 0 ? input.gap : UNSYS_CANVAS_LOADING_GAP;
  if (!bounds) return { x: TEXT_ORIGIN_X, y: TEXT_ORIGIN_Y };
  for (let step = 0; step < UNSYS_CANVAS_PLACEMENT_STEPS; step += 1) {
    const slots = [
      { x: bounds.minX, y: bounds.maxY + gap + step * (boxH + gap) },
      { x: bounds.maxX + gap + step * (boxW + gap), y: bounds.minY },
      { x: bounds.minX - boxW - gap - step * (boxW + gap), y: bounds.minY },
      { x: bounds.minX, y: bounds.minY - boxH - gap - step * (boxH + gap) },
    ];
    for (const slot of slots) {
      if (unsysCanvasBoxMisses(slot, boxW, boxH, input.obstacles)) {
        return { x: Math.round(slot.x), y: Math.round(slot.y) };
      }
    }
  }
  return {
    x: Math.round(bounds.minX),
    y: Math.round(bounds.maxY + gap + UNSYS_CANVAS_PLACEMENT_STEPS * (boxH + gap)),
  };
}

/**
 * Free top-left for a new group. Prefers a spot tucked against the cluster
 * (usually just underneath) over a jump a full box-width to the right.
 * If the nearby rings are full, the spot may sit off the visible board.
 */
export function unsysCanvasClusteredOrigin(input: {
  elements?: readonly UnsysCanvasBox[] | null;
  box: { width: number; height: number };
  gap?: number;
  viewportCenter?: { x: number; y: number } | null;
}): { x: number; y: number } {
  const boxW = Math.max(1, Number(input.box.width) || UNSYS_CANVAS_LOADING_BOX_WIDTH);
  const boxH = Math.max(1, Number(input.box.height) || UNSYS_CANVAS_LOADING_BOX_HEIGHT);
  const gap = Number(input.gap) > 0 ? Number(input.gap) : UNSYS_CANVAS_LOADING_GAP;
  const live = (input.elements ?? []).filter((el) => !el.isDeleted);
  return unsysCanvasFindClearOrigin({
    box: { width: boxW, height: boxH },
    obstacles: live,
    viewportCenter: input.viewportCenter,
    gap,
  });
}

/** Ids to select when a generated group should take the canvas focus. */
export function unsysCanvasSelectionIds(
  elements: readonly { id?: string | null; isDeleted?: boolean }[] | null | undefined,
): Record<string, true> {
  const ids: Record<string, true> = {};
  for (const el of elements ?? []) {
    const id = String(el?.id || "").trim();
    if (!id || el?.isDeleted) continue;
    ids[id] = true;
  }
  return ids;
}

/**
 * One placement step for every mode. Keeps a group whose real bounds miss
 * live obstacles. Otherwise slides the whole group, bound text included,
 * so internal offsets stay put. The new spot stays against the cluster.
 */
export function settleUnsysCanvasIncoming(
  incoming: readonly UnsysCanvasElement[],
  obstacles: readonly UnsysCanvasRectSource[],
): UnsysCanvasElement[] {
  const list = separateUnsysCanvasGroupOverlaps(incoming);
  if (!list.length) return list;
  if (!unsysCanvasIncomingOverlapsObstacles(list, obstacles)) return list;
  const footprint = unsysCanvasCollisionFootprint(list);
  if (!footprint) return list;
  const width = footprint.maxX - footprint.minX;
  const height = footprint.maxY - footprint.minY;
  const clustered = unsysCanvasClusteredOrigin({
    elements: obstacles,
    box: { width, height },
  });
  const tucked = translateUnsysCanvasElements(
    list,
    clustered.x - footprint.minX,
    clustered.y - footprint.minY,
  );
  if (!unsysCanvasIncomingOverlapsObstacles(tucked, obstacles)) return tucked;
  const slot = unsysCanvasFirstClearSlot({
    obstacles: unsysCanvasObstacleRects(obstacles),
    boxW: width,
    boxH: height,
    gap: UNSYS_CANVAS_LOADING_GAP,
  });
  return translateUnsysCanvasElements(
    list,
    slot.x - footprint.minX,
    slot.y - footprint.minY,
  );
}

/** Drop a second chapter-seed Work card when the board already has one. */
export function omitDuplicateChapterSeedIncoming(
  existing: readonly UnsysCanvasElement[],
  incoming: readonly UnsysCanvasElement[],
): UnsysCanvasElement[] {
  if (!unsysCanvasHasChapterSeed(existing)) return incoming.slice();
  const dropGroups = new Set<string>();
  const dropIds = new Set<string>();
  for (const el of incoming) {
    if (!el || el.customData?.[UNSYS_CANVAS_CHAPTER_SEED_CUSTOM_DATA_KEY] !== true) continue;
    if (el.id) dropIds.add(el.id);
    for (const groupId of el.groupIds ?? []) {
      if (groupId) dropGroups.add(String(groupId));
    }
  }
  if (!dropGroups.size && !dropIds.size) return incoming.slice();
  return incoming.filter((el) => {
    if (!el) return false;
    if (el.id && dropIds.has(el.id)) return false;
    return !(el.groupIds ?? []).some((groupId) => dropGroups.has(String(groupId)));
  });
}

/**
 * Paste host commit: drop ids, then slide the new group off whatever is
 * already on the live board. Marks that appeared after a snapshot stay put.
 */
export function pasteUnsysCanvasElements(input: {
  existing?: readonly UnsysCanvasElement[] | null;
  incoming?: readonly UnsysCanvasElement[] | null;
  removeIds?: readonly string[] | null;
}): UnsysCanvasElement[] {
  const remove = new Set((input.removeIds ?? []).map((id) => String(id || "")).filter(Boolean));
  const kept = (input.existing ?? []).filter((el) => el && (!el.id || !remove.has(el.id)));
  const keptIds = new Set(kept.map((el) => el.id));
  const uniqueIncoming = omitDuplicateChapterSeedIncoming(kept, input.incoming ?? []);
  const toAdd = uniqueIncoming.filter(
    (el) => el && typeof el === "object" && (!el.id || !keptIds.has(el.id)),
  );
  if (!toAdd.length) return kept.slice();
  const settled = settleUnsysCanvasIncoming(
    toAdd,
    kept.filter((el) => !el.isDeleted),
  );
  return [...kept, ...settled];
}

function unsysCanvasPlacementObstacles(
  existing: readonly UnsysCanvasElement[],
  reserved?: readonly { x: number; y: number }[] | null,
): Array<Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">> {
  return [
    ...existing.filter((el) => !el.isDeleted),
    ...unsysCanvasOriginOccupants(reserved),
  ];
}

/** Place a box in empty space beside the closest cluster, skipping overlaps. */
export function unsysCanvasEmptyNearbyOrigin(input: {
  elements?: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[] | null;
  near?: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[] | null;
  box?: { width?: number; height?: number };
  gap?: number;
}): { x: number; y: number } {
  const boxW = Number(input.box?.width) || UNSYS_CANVAS_LOADING_BOX_WIDTH;
  const boxH = Number(input.box?.height) || UNSYS_CANVAS_LOADING_BOX_HEIGHT;
  const gap = Number(input.gap) > 0 ? Number(input.gap) : UNSYS_CANVAS_LOADING_GAP;
  const nearBounds =
    unsysCanvasContentBounds(input.near ?? []) ??
    unsysCanvasContentBounds(input.elements ?? []);
  const obstacles = (input.elements ?? input.near ?? []).filter((el) => !el.isDeleted);
  return unsysCanvasFindClearOrigin({
    box: { width: boxW, height: boxH },
    obstacles,
    anchor: nearBounds,
    gap,
  });
}

/** Treat in-flight wait boxes as occupied so parallel asks do not share an origin. */
export function unsysCanvasOriginOccupants(
  origins: readonly { x: number; y: number }[] | null | undefined,
  box?: { width?: number; height?: number },
): Array<Pick<UnsysCanvasElement, "id" | "x" | "y" | "width" | "height" | "isDeleted">> {
  const width = Number(box?.width) || UNSYS_CANVAS_LOADING_BOX_WIDTH;
  const height = Number(box?.height) || UNSYS_CANVAS_LOADING_BOX_HEIGHT;
  return (origins ?? []).map((origin, index) => ({
    id: `unsys-origin-slot-${index}`,
    x: origin.x,
    y: origin.y,
    width,
    height,
    isDeleted: false,
  }));
}

export function unsysCanvasEmptyNearbyOriginWithReserved(input: {
  elements?: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[] | null;
  reserved?: readonly { x: number; y: number }[] | null;
  near?: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[] | null;
  box?: { width?: number; height?: number };
  gap?: number;
}): { x: number; y: number } {
  return unsysCanvasEmptyNearbyOrigin({
    ...input,
    elements: [...(input.elements ?? []), ...unsysCanvasOriginOccupants(input.reserved, input.box)],
  });
}

/**
 * Append an XAI turn onto the live board. Parallel asks must pass the current
 * scene (not the snapshot from when the prompt was sent) or later replies
 * replace earlier ones.
 */
export function mergeUnsysCanvasTurnOntoLiveWorkCanvas(
  liveScene: UnsysCanvasScene | null | undefined,
  payload: UnsysCanvasCanvasTurnPayload,
  input?: {
    fallbackOrigin?: { x?: number; y?: number } | null;
    reserved?: readonly { x: number; y: number }[] | null;
  },
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(liveScene);
  const origin =
    unsysCanvasFiniteOrigin(input?.fallbackOrigin) ??
    unsysCanvasEmptyNearbyOriginWithReserved({
      elements: current.elements,
      reserved: input?.reserved,
    });
  return placeTurn(current, payload, {
    origin,
    reserved: input?.reserved,
  });
}

export function placeUnsysCanvasLabeledNotes(input: {
  scene: UnsysCanvasScene | null | undefined;
  labels: readonly string[];
  near?: readonly UnsysCanvasElement[] | null;
  viewportCenter?: { x: number; y: number } | null;
  noteLabel?: string | null;
  customData?: Record<string, unknown> | null;
  width?: number | null;
}): { scene: UnsysCanvasScene; parts: UnsysCanvasElement[] } {
  const current = serializeUnsysCanvasScene(input.scene);
  const labels = input.labels.map((label) => String(label || "").trim()).filter(Boolean);
  if (!labels.length) return { scene: current, parts: [] };
  const textWidth = unsysCanvasXaiTextWidth(input.width) ?? UNSYS_CANVAS_TEXT_BOX_WIDTH;
  const sizes = labels.map((text) => unsysCanvasEstimateNoteSize(text, textWidth));
  const near = (input.near ?? []).filter((el) => el && !el.isDeleted);
  const anchor =
    unsysCanvasContentBounds(near) ??
    unsysCanvasContentBounds(current.elements.filter((el) => !el.isDeleted));
  const origins = unsysCanvasPlaceCardStack({
    boxes: sizes,
    obstacles: current.elements.filter((el) => !el.isDeleted),
    anchor,
    viewportCenter: input.viewportCenter,
    gap: UNSYS_CANVAS_OVERLAP_GAP + 8,
  });
  const created: UnsysCanvasElement[] = [];
  labels.forEach((text, index) => {
    const origin = origins[index] ?? { x: TEXT_ORIGIN_X, y: TEXT_ORIGIN_Y + index * 80 };
    const note = unsysCanvasXaiNoteElements({
      text,
      x: origin.x,
      y: origin.y,
      width: textWidth,
      label: input.noteLabel,
      customData: input.customData,
    });
    created.push(...note.elements);
  });
  const settled = settleUnsysCanvasIncoming(
    created,
    current.elements.filter((el) => !el.isDeleted),
  );
  return {
    scene: withUnsysCanvasAutoLayout({
      elements: [...current.elements, ...settled],
      appState: current.appState,
      files: current.files,
    }),
    parts: settled,
  };
}

export function unsysCanvasReplyOriginFromSelection(
  elements: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[],
  sceneElements?: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[] | null,
): { x: number; y: number } {
  return unsysCanvasEmptyNearbyOrigin({
    elements: sceneElements ?? elements,
    near: elements,
  });
}

export function createUnsysCanvasLoadingPlaceholder(input: {
  x: number;
  y: number;
  turnId: string;
}): UnsysCanvasElement {
  const converted = convertToExcalidrawElements([
    {
      type: "text",
      text: UNSYS_CANVAS_LOADING_TEXT,
      x: input.x,
      y: input.y,
      width: UNSYS_CANVAS_TEXT_BOX_WIDTH,
      autoResize: false,
      customData: {
        [UNSYS_CANVAS_LOADING_CUSTOM_DATA_KEY]: true,
        [UNSYS_CANVAS_CANVAS_CUSTOM_DATA_KEY]: true,
        turnId: input.turnId,
        author: "xai",
        pending: true,
      },
    },
  ]);
  return converted[0]!;
}

export function replaceUnsysCanvasLoadingPlaceholder(
  scene: UnsysCanvasScene | null | undefined,
  turnId: string,
  payload: UnsysCanvasCanvasTurnPayload,
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const loading = current.elements.find(
    (el) => isUnsysCanvasLoadingElement(el) && el.customData?.turnId === turnId,
  );
  const rest = loading
    ? current.elements.filter((el) => el.id !== loading.id)
    : current.elements;
  return placeTurn(
    { ...current, elements: rest },
    { ...payload, turnId },
    { origin: loading ? { x: loading.x, y: loading.y } : null },
  );
}
