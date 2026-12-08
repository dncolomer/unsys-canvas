/**
 * Work canvas chrome: prompt bar, Learn More, zoom, scroll, viewport, auto layout.
 */
import {
  UNSYS_CANVAS_OVERLAP_GAP,
  unsysCanvasNormalizedRect,
  unsysCanvasPositiveAreaOverlap,
  unsysCanvasRectsOverlap,
} from "@/lib/work-canvas/work-canvas-geometry";
import {
  UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY,
  UNSYS_CANVAS_LOADING_CUSTOM_DATA_KEY,
  asRecord,
  unsysCanvasContentBounds,
  unsysCanvasHasLiveElements,
  serializeUnsysCanvasScene,
  type UnsysCanvasAppState,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas-scene";

export function unsysCanvasAutoLayoutEnabled(
  appState: UnsysCanvasAppState | null | undefined,
): boolean {
  return asRecord(appState)[UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY] === true;
}

type UnsysLayoutUnit = {
  members: UnsysCanvasElement[];
  minX: number;
  minY: number;
  width: number;
  height: number;
};

const UNSYS_LAYOUT_DRAWING_GAP = 32;
const UNSYS_LAYOUT_SCHEMA_SNAP = 28;

function unsysCanvasBindingTargetId(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const id = (raw as { elementId?: unknown }).elementId;
  return typeof id === "string" && id.trim() ? id : null;
}

function unsysCanvasBoundEntryId(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const id = (raw as { id?: unknown }).id;
  return typeof id === "string" && id.trim() ? id : null;
}

function unsysCanvasLayoutRect(el: UnsysCanvasElement): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const rect = unsysCanvasNormalizedRect(el);
  if (rect) return rect;
  const x = Number(el.x) || 0;
  const y = Number(el.y) || 0;
  const w = Math.max(1, Math.abs(Number(el.width) || 0));
  const h = Math.max(1, Math.abs(Number(el.height) || 0));
  return { minX: x, minY: y, maxX: x + w, maxY: y + h };
}

function unsysCanvasConnectorEnds(el: UnsysCanvasElement): { x: number; y: number }[] {
  const x = Number(el.x) || 0;
  const y = Number(el.y) || 0;
  const pts = Array.isArray(el.points)
    ? el.points.filter((point) => Array.isArray(point) && point.length >= 2)
    : [];
  if (pts.length >= 2) {
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    return [
      { x: x + (Number(first[0]) || 0), y: y + (Number(first[1]) || 0) },
      { x: x + (Number(last[0]) || 0), y: y + (Number(last[1]) || 0) },
    ];
  }
  return [
    { x, y },
    { x: x + (Number(el.width) || 0), y: y + (Number(el.height) || 0) },
  ];
}

function unsysCanvasPointInRect(
  point: { x: number; y: number },
  box: { minX: number; minY: number; maxX: number; maxY: number },
  pad: number,
): boolean {
  return (
    point.x >= box.minX - pad &&
    point.x <= box.maxX + pad &&
    point.y >= box.minY - pad &&
    point.y <= box.maxY + pad
  );
}

/**
 * One layout unit is a whole composition: a labeled note, a group, a frame,
 * an arrow-linked schema, or a nearby freedraw. Loose notes stay separate so
 * masonry can un-overlap them without tearing drawings apart.
 */
function unsysCanvasLayoutUnits(elements: readonly UnsysCanvasElement[]): UnsysLayoutUnit[] {
  const live = elements.filter((el) => !el.isDeleted);
  if (!live.length) return [];
  const parent = new Map<string, string>();
  for (const el of live) parent.set(el.id, el.id);
  const find = (id: string): string => {
    const next = parent.get(id) ?? id;
    if (next === id) return id;
    const root = find(next);
    parent.set(id, root);
    return root;
  };
  const union = (a: string | null | undefined, b: string | null | undefined) => {
    const left = String(a || "");
    const right = String(b || "");
    if (!parent.has(left) || !parent.has(right)) return;
    const pa = find(left);
    const pb = find(right);
    if (pa !== pb) parent.set(pa, pb);
  };

  for (const el of live) {
    if (typeof el.containerId === "string" && el.containerId) union(el.id, el.containerId);
    if (typeof el.frameId === "string" && el.frameId) union(el.id, el.frameId);
    union(el.id, unsysCanvasBindingTargetId(el.startBinding));
    union(el.id, unsysCanvasBindingTargetId(el.endBinding));
    const bound = Array.isArray(el.boundElements) ? el.boundElements : [];
    for (const entry of bound) union(el.id, unsysCanvasBoundEntryId(entry));
  }

  const byGroup = new Map<string, string[]>();
  for (const el of live) {
    for (const groupId of el.groupIds ?? []) {
      const key = String(groupId || "").trim();
      if (!key) continue;
      const list = byGroup.get(key) ?? [];
      list.push(el.id);
      byGroup.set(key, list);
    }
  }
  for (const ids of byGroup.values()) {
    for (let i = 1; i < ids.length; i += 1) union(ids[0], ids[i]);
  }

  const strokes = live.filter((el) => el.type === "freedraw");
  for (let i = 0; i < strokes.length; i += 1) {
    const a = unsysCanvasLayoutRect(strokes[i]!);
    for (let j = i + 1; j < strokes.length; j += 1) {
      if (unsysCanvasRectsOverlap(a, unsysCanvasLayoutRect(strokes[j]!), UNSYS_LAYOUT_DRAWING_GAP)) {
        union(strokes[i]!.id, strokes[j]!.id);
      }
    }
    for (const other of live) {
      if (other.id === strokes[i]!.id || other.type === "text" || other.type === "freedraw") continue;
      const b = unsysCanvasNormalizedRect(other);
      if (!b) continue;
      if (
        unsysCanvasPositiveAreaOverlap(a, b) ||
        unsysCanvasRectsOverlap(a, b, 8)
      ) {
        union(strokes[i]!.id, other.id);
      }
    }
  }

  for (const el of live) {
    if (el.type !== "arrow" && el.type !== "line") continue;
    const ends = unsysCanvasConnectorEnds(el);
    for (const other of live) {
      if (other.id === el.id) continue;
      if (other.type === "text" && typeof other.containerId === "string" && other.containerId) continue;
      const box = unsysCanvasLayoutRect(other);
      if (ends.some((point) => unsysCanvasPointInRect(point, box, UNSYS_LAYOUT_SCHEMA_SNAP))) {
        union(el.id, other.id);
      }
    }
  }

  const clusters = new Map<string, UnsysCanvasElement[]>();
  for (const el of live) {
    const root = find(el.id);
    const members = clusters.get(root) ?? [];
    members.push(el);
    clusters.set(root, members);
  }
  const units: UnsysLayoutUnit[] = [];
  for (const members of clusters.values()) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const el of members) {
      const rect = unsysCanvasLayoutRect(el);
      minX = Math.min(minX, rect.minX);
      minY = Math.min(minY, rect.minY);
      maxX = Math.max(maxX, rect.maxX);
      maxY = Math.max(maxY, rect.maxY);
    }
    if (!Number.isFinite(minX)) continue;
    units.push({
      members,
      minX,
      minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    });
  }
  return units;
}

/**
 * Masonry pack of whole compositions (notes, drawings, linked schemas).
 * Members of a unit keep their relative geometry. Origin stays put so the
 * board does not jump.
 */
export function layoutUnsysCanvasBoard(
  scene: UnsysCanvasScene | null | undefined,
  gap = UNSYS_CANVAS_OVERLAP_GAP + 8,
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const units = unsysCanvasLayoutUnits(current.elements);
  if (units.length < 2) return current;
  const originX = Math.min(...units.map((unit) => unit.minX));
  const originY = Math.min(...units.map((unit) => unit.minY));
  const ordered = [...units].sort((a, b) => a.minY - b.minY || a.minX - b.minX);
  const totalArea = ordered.reduce((sum, unit) => sum + unit.width * unit.height, 0);
  const maxColH = Math.max(
    420,
    Math.round(Math.sqrt(Math.max(1, totalArea)) * 1.35),
    Math.max(...ordered.map((unit) => unit.height)),
  );
  type Col = { x: number; y: number; height: number; width: number };
  const columns: Col[] = [{ x: originX, y: originY, height: 0, width: 0 }];
  const placed = new Map<string, { x: number; y: number }>();
  for (const unit of ordered) {
    let col = columns.reduce((shortest, item) => (item.height < shortest.height ? item : shortest));
    if (col.height > 0 && col.height + unit.height + gap > maxColH) {
      const right = Math.max(...columns.map((item) => item.x + item.width));
      col = { x: right + gap, y: originY, height: 0, width: 0 };
      columns.push(col);
    }
    placed.set(unit.members[0]!.id, { x: col.x, y: originY + col.height });
    col.height += unit.height + gap;
    col.width = Math.max(col.width, unit.width);
  }
  const movedById = new Map<string, UnsysCanvasElement>();
  for (const unit of ordered) {
    const target = placed.get(unit.members[0]!.id);
    if (!target) continue;
    const dx = target.x - unit.minX;
    const dy = target.y - unit.minY;
    if (dx === 0 && dy === 0) continue;
    for (const el of unit.members) {
      movedById.set(el.id, {
        ...el,
        x: el.x + dx,
        y: el.y + dy,
        version: (Number(el.version) || 1) + 1,
      });
    }
  }
  if (!movedById.size) return current;
  return {
    ...current,
    elements: current.elements.map((el) => movedById.get(el.id) ?? el),
  };
}

export function withUnsysCanvasAutoLayout(
  scene: UnsysCanvasScene | null | undefined,
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  if (!unsysCanvasAutoLayoutEnabled(current.appState)) return current;
  return layoutUnsysCanvasBoard(current);
}

/**
 * Merge an XAI turn onto the chapter board: response text becomes a real
 * `type: "text"` element (plus optional extra skeletons), via the skeleton converter.
 */

export function isUnsysCanvasLoadingElement(el: UnsysCanvasElement | null | undefined): boolean {
  return Boolean(el?.customData?.[UNSYS_CANVAS_LOADING_CUSTOM_DATA_KEY]);
}

/**
 * Portrait thinking plate. Occupancy matches the overlay so rotating copy
 * cannot resize it. Legacy square fixtures still use UNSYS_CANVAS_LOADING_BOX_*.
 */
export const UNSYS_CANVAS_THINKING_OVERLAY_WIDTH = 156;
export const UNSYS_CANVAS_THINKING_OVERLAY_HEIGHT = 220;
export const UNSYS_CANVAS_REPLY_RESERVE_HEIGHT = UNSYS_CANVAS_THINKING_OVERLAY_HEIGHT;
/** Legacy square used by placement fixtures. */
export const UNSYS_CANVAS_LOADING_BOX_SIZE = 128;
export const UNSYS_CANVAS_LOADING_BOX_WIDTH = UNSYS_CANVAS_LOADING_BOX_SIZE;
export const UNSYS_CANVAS_LOADING_BOX_HEIGHT = UNSYS_CANVAS_LOADING_BOX_SIZE;
export const UNSYS_CANVAS_LOADING_GAP = 28;
export const UNSYS_CANVAS_LOADING_CLEARANCE = 16;

/** Scene origin after dragging the thinking plate. Screen pixels divide by zoom. */
export function unsysCanvasDragThinkingOrigin(input: {
  origin: { x: number; y: number };
  startClientX: number;
  startClientY: number;
  clientX: number;
  clientY: number;
  zoom?: number;
}): { x: number; y: number } {
  const zoom = Number(input.zoom);
  const scale = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  return {
    x: input.origin.x + (input.clientX - input.startClientX) / scale,
    y: input.origin.y + (input.clientY - input.startClientY) / scale,
  };
}

/** Same box occupancy and overlay markup share so rotating copy cannot resize it. */
export function unsysCanvasThinkingOverlayStyle(): {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  maxWidth: number;
  maxHeight: number;
} {
  return {
    width: UNSYS_CANVAS_THINKING_OVERLAY_WIDTH,
    height: UNSYS_CANVAS_THINKING_OVERLAY_HEIGHT,
    minWidth: UNSYS_CANVAS_THINKING_OVERLAY_WIDTH,
    minHeight: UNSYS_CANVAS_THINKING_OVERLAY_HEIGHT,
    maxWidth: UNSYS_CANVAS_THINKING_OVERLAY_WIDTH,
    maxHeight: UNSYS_CANVAS_THINKING_OVERLAY_HEIGHT,
  };
}

/**
 * One overlay id per in-flight prompt. A canvas ask occupies that prompt so
 * `askBusy` does not add a second "ask" chip for the same wait.
 */
export function unsysCanvasThinkingOccupancy(input: {
  askBusy?: boolean;
  canvasAskTurnIds?: readonly string[] | null;
}): string[] {
  const askIds: string[] = [];
  const seen = new Set<string>();
  for (const raw of input.canvasAskTurnIds ?? []) {
    const id = String(raw || "").trim();
    if (!id || id === "ask" || seen.has(id)) continue;
    seen.add(id);
    askIds.push(id);
  }
  if (askIds.length > 0) return askIds;
  if (input.askBusy) return ["ask"];
  return [];
}

/** Instant recenter at the current zoom via Excalidraw `setViewport`. */
export const UNSYS_CANVAS_VIEWPORT_OPTS = {
  fit: "none",
  animation: false,
} as const;

/**
 * Scroll offsets that place `bounds` at the viewport center (same formula as
 * Excalidraw `centerScrollOn` without sidebar offsets). Null when the viewport
 * size is unknown — do not write fake scroll into a seed scene.
 */
/**
 * Largest zoom at or below 1 that keeps `bounds` inside the viewport, then
 * the scroll that centers that box. Padding stays on every edge.
 */
export function unsysCanvasFitScroll(
  bounds: { minX: number; minY: number; maxX: number; maxY: number } | null | undefined,
  viewport: { width?: number; height?: number } | null | undefined,
  pad = 28,
): { scrollX: number; scrollY: number; zoom: number } | null {
  if (!bounds) return null;
  const width = Number(viewport?.width);
  const height = Number(viewport?.height);
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return null;
  const boardW = Math.max(1, bounds.maxX - bounds.minX);
  const boardH = Math.max(1, bounds.maxY - bounds.minY);
  const inset = Math.max(0, pad);
  const availW = Math.max(1, width - inset * 2);
  const availH = Math.max(1, height - inset * 2);
  const zoom = Math.min(1, availW / boardW, availH / boardH);
  if (!Number.isFinite(zoom) || zoom <= 0) return null;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  return {
    zoom,
    scrollX: width / 2 / zoom - centerX,
    scrollY: height / 2 / zoom - centerY,
  };
}

export function unsysCanvasCenterScroll(
  bounds: { minX: number; minY: number; maxX: number; maxY: number } | null | undefined,
  viewport: Pick<UnsysCanvasViewportAppState, "width" | "height" | "zoom"> | null | undefined,
): { scrollX: number; scrollY: number } | null {
  if (!bounds) return null;
  const width = Number(viewport?.width);
  const height = Number(viewport?.height);
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    return null;
  }
  const zoom = unsysCanvasZoomValue(viewport);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  return {
    scrollX: width / 2 / zoom - centerX,
    scrollY: height / 2 / zoom - centerY,
  };
}

/** Excalidraw `initialData` flag: center on live elements at first paint. */
export function unsysCanvasWithScrollToContent<T extends { elements?: unknown[] }>(
  scene: T,
): T & { scrollToContent?: boolean } {
  if (!unsysCanvasHasLiveElements(scene as unknown as UnsysCanvasScene)) return scene;
  return { ...scene, scrollToContent: true };
}

export const UNSYS_CANVAS_LEARN_MORE_LABEL = "Commands";
export const UNSYS_CANVAS_LEARN_MORE_BOX_WIDTH = 320;
/** Handle + named command rows + prompt row, used for viewport collision. */
export const UNSYS_CANVAS_LEARN_MORE_BOX_HEIGHT = 336;
export const UNSYS_CANVAS_LEARN_MORE_GAP = 8;
export const UNSYS_CANVAS_LEARN_MORE_VIEWPORT_PAD = 8;

/** Desktop Excalidraw shape island (not the mobile bottom bar). */
export const UNSYS_CANVAS_PROMPT_BAR_TOOLBAR_SELECTOR =
  ".App-top-bar .App-toolbar, .shapes-section .App-toolbar";
export const UNSYS_CANVAS_PROMPT_BAR_GAP = 8;
/** 1rem editor pad + tool island + gap, until the toolbar is measured. */
export const UNSYS_CANVAS_PROMPT_BAR_FALLBACK_TOP = 72;
/** Excalidraw shape island width until the toolbar is measured. */
export const UNSYS_CANVAS_PROMPT_BAR_FALLBACK_WIDTH = 480;

/** Host-relative top so the board prompt floats just under Excalidraw's toolbar. */
export function unsysCanvasPromptBarTop(
  toolbar: { bottom?: number } | null | undefined,
  host: { top?: number } | null | undefined,
  gap = UNSYS_CANVAS_PROMPT_BAR_GAP,
): number {
  const bottom = Number(toolbar?.bottom);
  const top = Number(host?.top);
  if (!Number.isFinite(bottom) || !Number.isFinite(top)) return UNSYS_CANVAS_PROMPT_BAR_FALLBACK_TOP;
  return Math.max(0, Math.round(bottom - top + gap));
}

/** Match the prompt cluster to the measured Excalidraw toolbox width. */
export function unsysCanvasPromptBarWidth(
  toolbar: { width?: number } | null | undefined,
  fallback = UNSYS_CANVAS_PROMPT_BAR_FALLBACK_WIDTH,
): number {
  const width = Number(toolbar?.width);
  if (!Number.isFinite(width) || width <= 0) return fallback;
  return Math.round(width);
}

export type UnsysCanvasBox = { left: number; right: number; top: number; bottom: number };

/** Tailwind max-w-2xl (42rem) as used by the 0.4.4 prompt widget. */
export const UNSYS_CANVAS_PROMPT_DOCK_BASE_MAX_WIDTH_PX = 672;
/** ~1.4× the 0.4.4 max width. */
export const UNSYS_CANVAS_PROMPT_DOCK_PREFERRED_MAX_WIDTH_PX = Math.round(
  UNSYS_CANVAS_PROMPT_DOCK_BASE_MAX_WIDTH_PX * 1.4,
);
export const UNSYS_CANVAS_PROMPT_DOCK_MIN_WIDTH_PX = 280;
export const UNSYS_CANVAS_PROMPT_DOCK_GAP_PX = 12;
/** Excalidraw footer islands sit on a 1rem inset until measured. */
export const UNSYS_CANVAS_PROMPT_DOCK_FALLBACK_BOTTOM_PX = 16;
export const UNSYS_CANVAS_PROMPT_DOCK_LEFT_SELECTOR =
  ".layer-ui__wrapper__footer-left, .zoom-actions, [data-testid='zoom-menu-trigger'], [data-testid='button-undo'], [data-testid='button-redo']";
export const UNSYS_CANVAS_PROMPT_DOCK_RIGHT_SELECTOR =
  ".disable-zen-mode, .help-icon, .layer-ui__wrapper__footer-right";
export const UNSYS_CANVAS_PROMPT_PANEL_CLEARANCE_VAR = "--unsys-canvas-prompt-panel-clearance";

function unsysCanvasBoxWidth(box: UnsysCanvasBox): number {
  return box.right - box.left;
}

/**
 * Center the prompt dock in the host, capped at the preferred max width, and
 * shrink/shift so it stays clear of footer islands (zoom / help / Exit zen).
 * The mini-map sits in the top-right and is not a dock width guard.
 */
export function unsysCanvasPromptDockMetrics(input: {
  host: UnsysCanvasBox;
  leftGuards?: UnsysCanvasBox[];
  rightGuards?: UnsysCanvasBox[];
  preferredMaxWidth?: number;
  minWidth?: number;
  gap?: number;
  fallbackBottom?: number;
}): { bottom: number; maxWidth: number; padLeft: number; padRight: number } {
  const gap = Number.isFinite(Number(input.gap)) ? Number(input.gap) : UNSYS_CANVAS_PROMPT_DOCK_GAP_PX;
  const minWidth = Math.max(
    1,
    Number.isFinite(Number(input.minWidth)) ? Number(input.minWidth) : UNSYS_CANVAS_PROMPT_DOCK_MIN_WIDTH_PX,
  );
  const preferred = Math.max(
    minWidth,
    Number.isFinite(Number(input.preferredMaxWidth))
      ? Number(input.preferredMaxWidth)
      : UNSYS_CANVAS_PROMPT_DOCK_PREFERRED_MAX_WIDTH_PX,
  );
  const fallbackBottom = Number.isFinite(Number(input.fallbackBottom))
    ? Number(input.fallbackBottom)
    : UNSYS_CANVAS_PROMPT_DOCK_FALLBACK_BOTTOM_PX;
  const host = input.host;
  const hostWidth = unsysCanvasBoxWidth(host);
  let left = host.left + gap;
  let right = host.right - gap;
  let bottom = fallbackBottom;

  for (const guard of input.leftGuards ?? []) {
    if (Number.isFinite(guard.bottom)) {
      const fromBottom = host.bottom - guard.bottom;
      if (Number.isFinite(fromBottom)) bottom = fromBottom;
    }
    if (Number.isFinite(guard.right)) left = Math.max(left, guard.right + gap);
  }
  for (const guard of input.rightGuards ?? []) {
    if (Number.isFinite(guard.left)) right = Math.min(right, guard.left - gap);
  }

  const available = Math.max(minWidth, right - left);
  const preferredWidth = Math.min(preferred, available, Math.max(minWidth, hostWidth - gap * 2));
  const center = (host.left + host.right) / 2;
  let dockLeft = center - preferredWidth / 2;
  let dockRight = center + preferredWidth / 2;
  if (dockLeft < left) {
    const shift = left - dockLeft;
    dockLeft += shift;
    dockRight += shift;
  }
  if (dockRight > right) {
    const shift = dockRight - right;
    dockLeft -= shift;
    dockRight -= shift;
  }
  dockLeft = Math.max(left, dockLeft);
  dockRight = Math.min(right, dockRight);
  const padLeft = Math.max(0, Math.round(dockLeft - host.left));
  const maxWidth = Math.round(Math.max(minWidth, dockRight - dockLeft));
  const padRight = Math.max(0, Math.round(hostWidth) - padLeft - maxWidth);
  return {
    bottom: Math.max(0, Math.round(bottom)),
    maxWidth,
    padLeft,
    padRight,
  };
}

/** Space between a dock-relative panel (`bottom-full`) and overlays above the form. */
export function unsysCanvasPromptPanelClearancePx(input: {
  dockTop: number;
  overlayTop: number;
  gap?: number;
}): number {
  const gap = Number.isFinite(Number(input.gap)) ? Number(input.gap) : UNSYS_CANVAS_PROMPT_DOCK_GAP_PX;
  const dockTop = Number(input.dockTop);
  const overlayTop = Number(input.overlayTop);
  if (![dockTop, overlayTop].every(Number.isFinite)) return Math.round(gap);
  return Math.max(gap, Math.round(dockTop - overlayTop + gap));
}

/** Keep dock panels inside the viewport on narrow / mobile widths. */
export const UNSYS_CANVAS_PROMPT_PANEL_VIEWPORT_PAD_PX = 8;

/**
 * CSS `left` for an absolutely positioned dock panel whose containing block
 * starts at `anchorLeft`. Aligns the panel with the dock (same x as the chip
 * and the dock's left edge), then clamps so it stays on screen.
 */
export function unsysCanvasPromptPanelOffsetLeftPx(input: {
  dockLeft: number;
  anchorLeft: number;
  panelWidth: number;
  viewportWidth: number;
  viewportLeft?: number;
  pad?: number;
}): number {
  const pad = Number.isFinite(Number(input.pad))
    ? Number(input.pad)
    : UNSYS_CANVAS_PROMPT_PANEL_VIEWPORT_PAD_PX;
  const viewLeft = Number.isFinite(Number(input.viewportLeft)) ? Number(input.viewportLeft) : 0;
  const viewWidth = Number(input.viewportWidth);
  const panelWidth = Math.max(0, Number(input.panelWidth) || 0);
  const dockLeft = Number(input.dockLeft);
  const anchorLeft = Number(input.anchorLeft);
  if (![viewWidth, dockLeft, anchorLeft].every(Number.isFinite) || viewWidth <= 0) return 0;
  const minLeft = viewLeft + pad;
  const maxLeft = viewLeft + viewWidth - pad - panelWidth;
  const left = clampUnsysRange(dockLeft, minLeft, Math.max(minLeft, maxLeft));
  return Math.round(left - anchorLeft);
}

/** Same inset as the floating Invite / board-name cluster (`right-3` / `top-3`). */
export const UNSYS_CANVAS_MINIMAP_INSET_PX = 12;
export const UNSYS_CANVAS_MINIMAP_GAP_PX = UNSYS_CANVAS_PROMPT_DOCK_GAP_PX;

function unsysCanvasBoxesOverlap(a: UnsysCanvasBox, b: UnsysCanvasBox, gap = 0): boolean {
  return a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;
}

/**
 * Park Excalidraw's `.minimap` in the top-right: same right edge as the header
 * buttons, a small gap below them, clear of the shape toolbar and host edges.
 */
export function unsysCanvasMinimapPlacement(input: {
  host: UnsysCanvasBox;
  mapWidth: number;
  mapHeight: number;
  header?: UnsysCanvasBox | null;
  toolbar?: UnsysCanvasBox | null;
  gap?: number;
  inset?: number;
}): { left: number; top: number } {
  const gap = Number.isFinite(Number(input.gap)) ? Number(input.gap) : UNSYS_CANVAS_MINIMAP_GAP_PX;
  const inset = Number.isFinite(Number(input.inset))
    ? Number(input.inset)
    : UNSYS_CANVAS_MINIMAP_INSET_PX;
  const mapWidth = Math.max(1, Number(input.mapWidth) || 1);
  const mapHeight = Math.max(1, Number(input.mapHeight) || 1);
  const host = input.host;
  const header = input.header;
  const toolbar = input.toolbar;
  const right =
    header && Number.isFinite(header.right) ? header.right : host.right - inset;
  let top =
    header && Number.isFinite(header.bottom) ? header.bottom + gap : host.top + inset;
  const minLeft = host.left + inset;
  const maxLeft = host.right - inset - mapWidth;
  let left = right - mapWidth;
  left = clampUnsysRange(left, minLeft, Math.max(minLeft, maxLeft));
  top = Math.max(top, host.top + inset);

  const candidate = (): UnsysCanvasBox => ({
    left,
    right: left + mapWidth,
    top,
    bottom: top + mapHeight,
  });
  if (toolbar && unsysCanvasBoxesOverlap(candidate(), toolbar, gap)) {
    top = Math.max(top, toolbar.bottom + gap);
    left = clampUnsysRange(right - mapWidth, minLeft, Math.max(minLeft, maxLeft));
  }

  const maxTop = host.bottom - inset - mapHeight;
  top = clampUnsysRange(top, host.top + inset, Math.max(host.top + inset, maxTop));
  left = clampUnsysRange(left, minLeft, Math.max(minLeft, maxLeft));
  return { left: Math.round(left), top: Math.round(top) };
}

export type UnsysCanvasViewportAppState = {
  zoom?: { value?: number } | number | null;
  scrollX?: number;
  scrollY?: number;
  offsetLeft?: number;
  offsetTop?: number;
  width?: number;
  height?: number;
};

export function unsysCanvasZoomValue(appState: UnsysCanvasViewportAppState | null | undefined): number {
  const zoom = appState?.zoom;
  const value = typeof zoom === "number" ? zoom : zoom?.value;
  return Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 1;
}

export const UNSYS_CANVAS_MIN_ZOOM = 0.1;
export const UNSYS_CANVAS_MAX_ZOOM = 30;

export function unsysCanvasNormalizedZoom(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return 1;
  return Math.min(UNSYS_CANVAS_MAX_ZOOM, Math.max(UNSYS_CANVAS_MIN_ZOOM, zoom));
}

/**
 * Zoom about a viewport point (same formula as Excalidraw `getStateForZoom`).
 * Negative deltaY zooms in.
 */
export function unsysCanvasZoomAtPoint(input: {
  zoom: number;
  scrollX: number;
  scrollY: number;
  offsetLeft?: number;
  offsetTop?: number;
  viewportX: number;
  viewportY: number;
  deltaY: number;
}): { zoom: number; scrollX: number; scrollY: number } {
  const current = unsysCanvasNormalizedZoom(input.zoom);
  const sign = Math.sign(input.deltaY) || 1;
  const absDelta = Math.abs(Number(input.deltaY) || 0);
  const maxStep = 10;
  const delta = absDelta > maxStep ? maxStep * sign : Number(input.deltaY) || 0;
  let nextZoom = current - delta / 100;
  nextZoom +=
    Math.log10(Math.max(1, current)) * -sign * Math.min(1, absDelta / 20);
  nextZoom = unsysCanvasNormalizedZoom(nextZoom);
  const appLayerX = Number(input.viewportX) - (Number(input.offsetLeft) || 0);
  const appLayerY = Number(input.viewportY) - (Number(input.offsetTop) || 0);
  const baseScrollX = input.scrollX + (appLayerX - appLayerX / current);
  const baseScrollY = input.scrollY + (appLayerY - appLayerY / current);
  return {
    zoom: nextZoom,
    scrollX: baseScrollX - (appLayerX - appLayerX / nextZoom),
    scrollY: baseScrollY - (appLayerY - appLayerY / nextZoom),
  };
}

function clampUnsysRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

/** Excalidraw scene → container coordinates (same formula as sceneCoordsToViewportCoords). */
export function unsysCanvasSceneToViewport(
  scene: { x: number; y: number },
  appState: UnsysCanvasViewportAppState | null | undefined,
): { x: number; y: number } {
  const zoom = unsysCanvasZoomValue(appState);
  const scrollX = Number(appState?.scrollX) || 0;
  const scrollY = Number(appState?.scrollY) || 0;
  const offsetLeft = Number(appState?.offsetLeft) || 0;
  const offsetTop = Number(appState?.offsetTop) || 0;
  return {
    x: (scene.x + scrollX) * zoom + offsetLeft,
    y: (scene.y + scrollY) * zoom + offsetTop,
  };
}

/** Excalidraw container coordinates → scene (same formula as viewportCoordsToSceneCoords). */
export function unsysCanvasViewportToScene(
  point: { x: number; y: number },
  appState: UnsysCanvasViewportAppState | null | undefined,
): { x: number; y: number } {
  const zoom = unsysCanvasZoomValue(appState);
  const scrollX = Number(appState?.scrollX) || 0;
  const scrollY = Number(appState?.scrollY) || 0;
  const offsetLeft = Number(appState?.offsetLeft) || 0;
  const offsetTop = Number(appState?.offsetTop) || 0;
  return {
    x: (point.x - offsetLeft) / zoom - scrollX,
    y: (point.y - offsetTop) / zoom - scrollY,
  };
}

/** Scene point at the center of the visible canvas. Null when the view size is unknown. */
export function unsysCanvasViewportCenter(
  appState: UnsysCanvasViewportAppState | null | undefined,
): { x: number; y: number } | null {
  const width = Number(appState?.width);
  const height = Number(appState?.height);
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return null;
  return unsysCanvasViewportToScene({ x: width / 2, y: height / 2 }, appState);
}

/** Top-left so `box` sits on `center`. */
export function unsysCanvasOriginCenteredOn(
  center: { x: number; y: number },
  box: { width?: number; height?: number },
): { x: number; y: number } {
  return {
    x: Math.round(center.x - (Number(box.width) || 0) / 2),
    y: Math.round(center.y - (Number(box.height) || 0) / 2),
  };
}

/**
 * Minimal pan that brings `elements` into view. Null when they already sit
 * inside the viewport (with padding) so a command does not yank the camera.
 * Never changes zoom. If the box is larger than the view, snap the near edge.
 */
export function unsysCanvasRevealScroll(
  elements: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[],
  appState: UnsysCanvasViewportAppState | null | undefined,
  pad = 40,
): { scrollX: number; scrollY: number } | null {
  const live = elements.filter((el) => !el.isDeleted);
  const bounds = unsysCanvasContentBounds(live);
  const width = Number(appState?.width) || 0;
  const height = Number(appState?.height) || 0;
  if (!bounds || width <= 0 || height <= 0) return null;
  const zoom = unsysCanvasZoomValue(appState);
  const inset = Math.max(0, pad);
  const viewLeft = inset;
  const viewTop = inset;
  const viewRight = Math.max(inset + 1, width - inset);
  const viewBottom = Math.max(inset + 1, height - inset);
  let scrollX = Number(appState?.scrollX) || 0;
  let scrollY = Number(appState?.scrollY) || 0;
  const offsetLeft = Number(appState?.offsetLeft) || 0;
  const offsetTop = Number(appState?.offsetTop) || 0;
  const projectX = (sceneX: number, nextScrollX: number) =>
    (sceneX + nextScrollX) * zoom + offsetLeft;
  const projectY = (sceneY: number, nextScrollY: number) =>
    (sceneY + nextScrollY) * zoom + offsetTop;
  const left = projectX(bounds.minX, scrollX);
  const right = projectX(bounds.maxX, scrollX);
  const top = projectY(bounds.minY, scrollY);
  const bottom = projectY(bounds.maxY, scrollY);
  if (left >= viewLeft && right <= viewRight && top >= viewTop && bottom <= viewBottom) {
    return null;
  }
  if (left < viewLeft) scrollX += (viewLeft - left) / zoom;
  else if (right > viewRight) scrollX -= (right - viewRight) / zoom;
  if (top < viewTop) scrollY += (viewTop - top) / zoom;
  else if (bottom > viewBottom) scrollY -= (bottom - viewBottom) / zoom;
  if (
    Math.abs(scrollX - (Number(appState?.scrollX) || 0)) < 0.5 &&
    Math.abs(scrollY - (Number(appState?.scrollY) || 0)) < 0.5
  ) {
    return null;
  }
  return { scrollX, scrollY };
}

/**
 * True when a new mark sits outside the current view. Replies that land
 * inside the thinking plate should not pan the board.
 */
export function unsysCanvasMarksNeedScroll(
  elements: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[],
  appState: UnsysCanvasViewportAppState | null | undefined,
  pad = 16,
): boolean {
  const rect = unsysCanvasSelectionViewportRect(
    elements.filter((el) => !el.isDeleted),
    appState,
  );
  if (!rect) return false;
  const width = Number(appState?.width) || 0;
  const height = Number(appState?.height) || 0;
  if (width <= 0 || height <= 0) return false;
  return (
    rect.left < pad ||
    rect.top < pad ||
    rect.right > width - pad ||
    rect.bottom > height - pad
  );
}

export function unsysCanvasSelectionViewportRect(
  elements: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[],
  appState: UnsysCanvasViewportAppState | null | undefined,
): { left: number; top: number; right: number; bottom: number } | null {
  const bounds = unsysCanvasContentBounds(elements);
  if (!bounds) return null;
  const topLeft = unsysCanvasSceneToViewport({ x: bounds.minX, y: bounds.minY }, appState);
  const bottomRight = unsysCanvasSceneToViewport({ x: bounds.maxX, y: bounds.maxY }, appState);
  return {
    left: Math.min(topLeft.x, bottomRight.x),
    top: Math.min(topLeft.y, bottomRight.y),
    right: Math.max(topLeft.x, bottomRight.x),
    bottom: Math.max(topLeft.y, bottomRight.y),
  };
}

export type UnsysCanvasHostRect = { left?: number; top?: number };

/** Excalidraw viewport coords → overlay host (absolute child of the canvas host). */
export function unsysCanvasViewportToHost(
  point: { x: number; y: number },
  host?: UnsysCanvasHostRect | null,
): { x: number; y: number } {
  return {
    x: point.x - (Number(host?.left) || 0),
    y: point.y - (Number(host?.top) || 0),
  };
}

export function unsysCanvasSelectionHostRect(
  elements: readonly Pick<UnsysCanvasElement, "x" | "y" | "width" | "height" | "isDeleted">[],
  appState: UnsysCanvasViewportAppState | null | undefined,
  host?: UnsysCanvasHostRect | null,
): { left: number; top: number; right: number; bottom: number } | null {
  const rect = unsysCanvasSelectionViewportRect(elements, appState);
  if (!rect) return null;
  const originLeft = Number(host?.left) || 0;
  const originTop = Number(host?.top) || 0;
  return {
    left: rect.left - originLeft,
    top: rect.top - originTop,
    right: rect.right - originLeft,
    bottom: rect.bottom - originTop,
  };
}

export function placeUnsysLearnMorePrompt(input: {
  selection: { left: number; top: number; right: number; bottom: number } | null | undefined;
  viewport: { left?: number; top?: number; width: number; height: number };
  box?: { width?: number; height?: number };
}): { left: number; top: number } | null {
  if (!input.selection) return null;
  const viewLeft = Number(input.viewport.left) || 0;
  const viewTop = Number(input.viewport.top) || 0;
  const viewW = Number(input.viewport.width) || 0;
  const viewH = Number(input.viewport.height) || 0;
  if (viewW <= 0 || viewH <= 0) return null;
  const pad = UNSYS_CANVAS_LEARN_MORE_VIEWPORT_PAD;
  const boxW = Math.min(
    input.box?.width ?? UNSYS_CANVAS_LEARN_MORE_BOX_WIDTH,
    Math.max(0, viewW - pad * 2),
  );
  const boxH = Math.min(
    input.box?.height ?? UNSYS_CANVAS_LEARN_MORE_BOX_HEIGHT,
    Math.max(0, viewH - pad * 2),
  );
  if (boxW <= 0 || boxH <= 0) return null;
  const minLeft = viewLeft + pad;
  const maxLeft = viewLeft + viewW - boxW - pad;
  const minTop = viewTop + pad;
  const maxTop = viewTop + viewH - boxH - pad;
  const sel = input.selection;
  const left = (sel.left + sel.right) / 2 - boxW / 2;
  let top = sel.bottom + UNSYS_CANVAS_LEARN_MORE_GAP;
  if (top > maxTop) top = sel.top - UNSYS_CANVAS_LEARN_MORE_GAP - boxH;
  return {
    left: Math.round(clampUnsysRange(left, minLeft, maxLeft)),
    top: Math.round(clampUnsysRange(top, minTop, maxTop)),
  };
}

export function ileLearnMorePromptPlacement(input: {
  elements: readonly Pick<UnsysCanvasElement, "id" | "x" | "y" | "width" | "height" | "isDeleted">[];
  selectedElementIds?: Record<string, unknown> | null;
  appState?: UnsysCanvasViewportAppState | null;
  viewport?: { left?: number; top?: number; width?: number; height?: number } | null;
  /** Canvas host bounding origin; Commands is absolutely positioned inside it. */
  host?: UnsysCanvasHostRect | null;
}): { count: number; left: number; top: number } | null {
  const ids = input.selectedElementIds ?? {};
  const selected = input.elements.filter((el) => el?.id && ids[el.id] && !el.isDeleted);
  if (!selected.length) return null;
  const appState = input.appState ?? {};
  const hasHost = input.host != null;
  const viewport = {
    left: hasHost
      ? Number(input.viewport?.left) || 0
      : (input.viewport?.left ?? Number(appState.offsetLeft)) || 0,
    top: hasHost
      ? Number(input.viewport?.top) || 0
      : (input.viewport?.top ?? Number(appState.offsetTop)) || 0,
    width: Number(input.viewport?.width) || Number(appState.width) || 0,
    height: Number(input.viewport?.height) || Number(appState.height) || 0,
  };
  const placed = placeUnsysLearnMorePrompt({
    selection: unsysCanvasSelectionHostRect(selected, appState, input.host),
    viewport,
  });
  if (!placed) return null;
  return { count: selected.length, ...placed };
}

export function ileLearnMoreSelectionKey(
  selectedElementIds?: Record<string, unknown> | null,
): string {
  return Object.keys(selectedElementIds ?? {})
    .filter((id) => Boolean(selectedElementIds?.[id]))
    .sort()
    .join(",");
}

/** "commands" means a canvas element is selected. Commands run from the right-click menu. */
export function unsysCanvasPromptMode(
  selectedElementIds?: Record<string, unknown> | null,
): "commands" | "ask" {
  return ileLearnMoreSelectionKey(selectedElementIds) ? "commands" : "ask";
}

/**
 * Commands is visible only while a selection exists. Empty ids hide it
 * even when the pointer is down (click-away must not leave it pinned).
 */
export function ileLearnMoreVisiblePlacement(input: {
  selectedElementIds?: Record<string, unknown> | null;
  pointerBusy?: boolean;
  placed?: { count: number; left: number; top: number } | null;
}): { count: number; left: number; top: number } | null {
  void input.pointerBusy;
  if (!ileLearnMoreSelectionKey(input.selectedElementIds)) return null;
  return input.placed ?? null;
}

export type UnsysLearnMoreFollowOffset = { dx: number; dy: number };

/** Prompt position relative to the selection's host-space top-left. */
export function ileLearnMoreFollowOffset(
  prompt: { left: number; top: number } | null | undefined,
  selection: { left: number; top: number } | null | undefined,
): UnsysLearnMoreFollowOffset | null {
  if (!prompt || !selection) return null;
  const left = Number(prompt.left);
  const top = Number(prompt.top);
  const selLeft = Number(selection.left);
  const selTop = Number(selection.top);
  if (![left, top, selLeft, selTop].every(Number.isFinite)) return null;
  return { dx: left - selLeft, dy: top - selTop };
}

/** Apply a stored Commands offset as the selection moves. */
export function ileLearnMoreFollowPosition(
  selection: { left: number; top: number } | null | undefined,
  offset: UnsysLearnMoreFollowOffset | null | undefined,
): { left: number; top: number } | null {
  if (!selection || !offset) return null;
  const selLeft = Number(selection.left);
  const selTop = Number(selection.top);
  const dx = Number(offset.dx);
  const dy = Number(offset.dy);
  if (![selLeft, selTop, dx, dy].every(Number.isFinite)) return null;
  return { left: selLeft + dx, top: selTop + dy };
}

export function unsysCanvasPointerBusy(
  appState:
    | {
        cursorButton?: string | null;
        isResizing?: boolean;
        isRotating?: boolean;
        draggingElement?: unknown;
      }
    | null
    | undefined,
): boolean {
  if (!appState) return false;
  if (appState.cursorButton === "down") return true;
  if (appState.isResizing || appState.isRotating) return true;
  if (appState.draggingElement) return true;
  return false;
}

export function clampUnsysLearnMorePosition(input: {
  left: number;
  top: number;
  viewport: { left?: number; top?: number; width: number; height: number };
  box?: { width?: number; height?: number };
}): { left: number; top: number } {
  const viewLeft = Number(input.viewport.left) || 0;
  const viewTop = Number(input.viewport.top) || 0;
  const viewW = Number(input.viewport.width) || 0;
  const viewH = Number(input.viewport.height) || 0;
  const pad = UNSYS_CANVAS_LEARN_MORE_VIEWPORT_PAD;
  const boxW = Math.min(
    input.box?.width ?? UNSYS_CANVAS_LEARN_MORE_BOX_WIDTH,
    Math.max(0, viewW - pad * 2),
  );
  const boxH = Math.min(
    input.box?.height ?? UNSYS_CANVAS_LEARN_MORE_BOX_HEIGHT,
    Math.max(0, viewH - pad * 2),
  );
  const minLeft = viewLeft + pad;
  const maxLeft = viewLeft + viewW - boxW - pad;
  const minTop = viewTop + pad;
  const maxTop = viewTop + viewH - boxH - pad;
  return {
    left: Math.round(clampUnsysRange(input.left, minLeft, maxLeft)),
    top: Math.round(clampUnsysRange(input.top, minTop, maxTop)),
  };
}
