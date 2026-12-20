/**
 * Work canvas scene: types, serialize, seed, chapter store, timer-reset seed.
 * Pure over scene JSON so tests can drive it without mounting Excalidraw.
 *
 * Element conversion follows Excalidraw's skeleton API
 * (`convertToExcalidrawElements`): skeletons in, real scene elements out.
 */
import {
  createUnsysSessionContextStore,
  UNSYS_SESSION_GLOBAL_CONTEXT_KEY,
  unsysCanvasChapterCanvasInitialScene,
  readUnsysFocusedChapterWorkspace,
  resolveUnsysChapterContextKey,
} from "@/lib/session-global-context";
import {
  UNSYS_CANVAS_CANVAS_SHAPE_TYPES,
  type UnsysCanvasCanvasShapeType,
} from "@/lib/work-canvas/work-canvas-prompts";
import { unsysCanvasTextHasLatex } from "@/lib/work-canvas/work-canvas-latex";

export const UNSYS_CANVAS_CANVAS_CUSTOM_DATA_KEY = "unsysCanvasTurn" as const;
export const UNSYS_CANVAS_LOADING_CUSTOM_DATA_KEY = "unsysCanvasLoading" as const;
export const UNSYS_CANVAS_NOTE_CUSTOM_DATA_KEY = "unsysCanvasNote" as const;
export const UNSYS_CANVAS_CHAPTER_SEED_CUSTOM_DATA_KEY = "unsysCanvasChapterSeed" as const;
export const UNSYS_CANVAS_COMPRESS_WORK_CUSTOM_DATA_KEY = "ileCompressWork" as const;
export const UNSYS_CANVAS_LOADING_TEXT = "Thinking ...";

const UNSYS_CANVAS_CANVAS_SHAPE_SET = new Set<string>(UNSYS_CANVAS_CANVAS_SHAPE_TYPES);

const UNSYS_CANVAS_CANVAS_SHAPE_ALIASES: Record<string, UnsysCanvasCanvasShapeType> = {
  text: "text",
  rectangle: "rectangle",
  rect: "rectangle",
  box: "rectangle",
  square: "rectangle",
  diamond: "diamond",
  rhombus: "diamond",
  ellipse: "ellipse",
  circle: "ellipse",
  oval: "ellipse",
  arrow: "arrow",
  line: "line",
  freedraw: "freedraw",
  scribble: "freedraw",
  draw: "freedraw",
  frame: "frame",
  image: "image",
};

export function unsysCanvasXaiShapeType(raw: unknown): UnsysCanvasCanvasShapeType | null {
  const key = String(raw || "")
    .trim()
    .toLowerCase();
  if (!key) return null;
  const aliased = UNSYS_CANVAS_CANVAS_SHAPE_ALIASES[key];
  if (aliased) return aliased;
  return UNSYS_CANVAS_CANVAS_SHAPE_SET.has(key) ? (key as UnsysCanvasCanvasShapeType) : null;
}

export type UnsysCanvasAppState = Record<string, unknown>;
export type UnsysCanvasFiles = Record<string, unknown>;

export type UnsysCanvasElement = {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: string;
  strokeWidth: number;
  strokeStyle: string;
  roughness: number;
  opacity: number;
  groupIds: string[];
  frameId: string | null;
  roundness: { type: number; value?: number } | null;
  seed: number;
  version: number;
  versionNonce: number;
  isDeleted: boolean;
  boundElements: unknown[] | null;
  updated: number;
  link: string | null;
  locked: boolean;
  customData?: Record<string, unknown> | null;
  text?: string;
  originalText?: string;
  fontSize?: number;
  fontFamily?: number;
  textAlign?: string;
  verticalAlign?: string;
  containerId?: string | null;
  autoResize?: boolean;
  lineHeight?: number;
  points?: number[][];
  fileId?: string;
  scale?: [number, number];
  [key: string]: unknown;
};

export type UnsysCanvasScene = {
  elements: UnsysCanvasElement[];
  appState: UnsysCanvasAppState;
  files: UnsysCanvasFiles;
};

/** Skeleton accepted by convertUnsysCanvasSkeletons (Excalidraw skeleton shape). */
export type UnsysCanvasSkeleton = {
  type: string;
  id?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  fileId?: string;
  strokeColor?: string;
  backgroundColor?: string;
  label?: { text?: string };
  customData?: Record<string, unknown> | null;
  [key: string]: unknown;
};

/** XAI may choose the coaching text box. Outside this range we clamp. */
export const UNSYS_CANVAS_TEXT_BOX_MIN_WIDTH = 96;
export const UNSYS_CANVAS_TEXT_BOX_MAX_WIDTH = 640;

export type UnsysCanvasCanvasTurnPayload = {
  text?: string | null;
  /** Width of the coaching text box, when XAI sets one. */
  textWidth?: number | null;
  elements?: UnsysCanvasSkeleton[] | null;
  turnId?: string | null;
  origin?: { x?: number; y?: number } | null;
  /** Header on the Work card. Command name when the turn came from a command. */
  label?: string | null;
};

/** Finite text-box width from an XAI reply. Missing or invalid → null (default box). */
export function unsysCanvasXaiTextWidth(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const width = Number(raw);
  if (!Number.isFinite(width) || width <= 0) return null;
  return Math.min(
    UNSYS_CANVAS_TEXT_BOX_MAX_WIDTH,
    Math.max(UNSYS_CANVAS_TEXT_BOX_MIN_WIDTH, Math.round(width)),
  );
}

/** Finite scene origin from XAI JSON (or apply payload). Invalid → null (fallback). */
export function unsysCanvasFiniteOrigin(
  raw: { x?: unknown; y?: unknown } | null | undefined,
): { x: number; y: number } | null {
  if (!raw || typeof raw !== "object") return null;
  if (raw.x == null || raw.y == null) return null;
  const x = Number(raw.x);
  const y = Number(raw.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

export const DEFAULT_FONT_SIZE = 20;
export const DEFAULT_LINE_HEIGHT = 1.25;
export const DEFAULT_DIMENSION = 100;
export const TEXT_GAP_Y = 48;
export const TEXT_ORIGIN_X = 80;
export const TEXT_ORIGIN_Y = 80;
/** Wide column so chapter seed and replies stay readable on the board. */
export const UNSYS_CANVAS_TEXT_BOX_WIDTH = 520;

let skeletonSeq = 0;

export function nextElementId(prefix = "ile"): string {
  skeletonSeq += 1;
  return `${prefix}${Date.now().toString(36)}${skeletonSeq.toString(36)}`;
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return { ...(value as Record<string, unknown>) };
}

function cloneJson<T>(value: T): T {
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
}

export const UNSYS_CANVAS_DEFAULT_GRID_SIZE = 20;
/** Excalidraw FONT_FAMILY.Nunito */
export const UNSYS_CANVAS_FONT_FAMILY = 6;
/** Excalidraw dark theme inverts the canvas: stored black renders as white. */
export const UNSYS_CANVAS_STROKE_COLOR = "#1e1e1e";

/**
 * Excalidraw `STROKE_WIDTH.thin`. Freedraw renders at `strokeWidth * 4.25`,
 * so 1 is half of Excalidraw's shipped default (2).
 */
export const UNSYS_CANVAS_STROKE_WIDTH = 1;

/** Excalidraw `DEFAULT_ELEMENT_PROPS.strokeWidth` before our Work-canvas default. */
export const EXCALIDRAW_DEFAULT_STROKE_WIDTH = 2;

/** Grid off and zen mode on, unless this scene already stored a choice. */
export const UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY = "ileAutoLayoutEnabled";

/** Filled triangle is smaller than Excalidraw's default line "arrow" head. */
export const UNSYS_CANVAS_END_ARROWHEAD = "triangle" as const;

/** Excalidraw `currentItemRoundness`. Sharp squares, diamonds, and boxes. */
export const UNSYS_CANVAS_ROUNDNESS = "sharp" as const;
/** Excalidraw's shipped edge default before our Work-canvas default. */
export const EXCALIDRAW_DEFAULT_ROUNDNESS = "round" as const;

/** Org board chrome: stored (pre-invert) Excalidraw colors plus zen/grid defaults. */
export type UnsysCanvasChrome = {
  viewBackgroundColor?: string | null;
  currentItemStrokeColor?: string | null;
  zenModeEnabled?: boolean | null;
  gridModeEnabled?: boolean | null;
};

export type UnsysCanvasGridAppStateOptions = {
  migrateLegacyStrokeWidth?: boolean;
  migrateLegacyRoundness?: boolean;
  chrome?: UnsysCanvasChrome | null;
};

export function withUnsysCanvasGridAppState(
  appState: UnsysCanvasAppState | null | undefined,
  options?: UnsysCanvasGridAppStateOptions,
): UnsysCanvasAppState {
  const next = asRecord(appState);
  const chrome = options?.chrome;
  if (typeof next.gridModeEnabled !== "boolean") {
    next.gridModeEnabled = typeof chrome?.gridModeEnabled === "boolean" ? chrome.gridModeEnabled : false;
  }
  if (typeof next.zenModeEnabled !== "boolean") {
    next.zenModeEnabled = typeof chrome?.zenModeEnabled === "boolean" ? chrome.zenModeEnabled : true;
  }
  if (typeof next[UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY] !== "boolean") {
    next[UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY] = false;
  }
  if (typeof next.gridSize !== "number" || next.gridSize <= 0) {
    next.gridSize = UNSYS_CANVAS_DEFAULT_GRID_SIZE;
  }
  const chromeStroke = String(chrome?.currentItemStrokeColor || "").trim();
  if (typeof next.currentItemStrokeColor !== "string" || !String(next.currentItemStrokeColor).trim()) {
    next.currentItemStrokeColor = chromeStroke || UNSYS_CANVAS_STROKE_COLOR;
  }
  const chromeBackground = String(chrome?.viewBackgroundColor || "").trim();
  if (chromeBackground) next.viewBackgroundColor = chromeBackground;
  const strokeWidth = Number(next.currentItemStrokeWidth);
  const legacyDefault =
    options?.migrateLegacyStrokeWidth === true && strokeWidth === EXCALIDRAW_DEFAULT_STROKE_WIDTH;
  if (!Number.isFinite(strokeWidth) || strokeWidth <= 0 || legacyDefault) {
    next.currentItemStrokeWidth = UNSYS_CANVAS_STROKE_WIDTH;
  }
  next.currentItemFontFamily = UNSYS_CANVAS_FONT_FAMILY;
  const roundness = next.currentItemRoundness;
  const legacyRound =
    options?.migrateLegacyRoundness === true && roundness === EXCALIDRAW_DEFAULT_ROUNDNESS;
  if ((roundness !== "round" && roundness !== "sharp") || legacyRound) {
    next.currentItemRoundness = UNSYS_CANVAS_ROUNDNESS;
  }
  if (typeof next.currentItemEndArrowhead !== "string" && next.currentItemEndArrowhead !== null) {
    next.currentItemEndArrowhead = UNSYS_CANVAS_END_ARROWHEAD;
  }
  if (!unsysCanvasStoredToolType(next.activeTool)) {
    next.activeTool = { type: "text" };
  }
  return next;
}

/** Restyle previous chrome ink so a live stroke picker is visible on existing marks. */
export function unsysCanvasRestyleChromeInk<T extends { strokeColor?: unknown }>(
  elements: readonly T[],
  fromColors: readonly string[],
  nextStroke: string,
): T[] {
  const next = String(nextStroke || "").trim();
  if (!next) return elements as T[];
  const from = new Set(
    fromColors
      .map((color) => String(color || "").trim().toLowerCase())
      .filter(Boolean),
  );
  if (from.size === 0) return elements as T[];
  let changed = false;
  const mapped = elements.map((element) => {
    const stroke = String(element.strokeColor || "").trim();
    if (!stroke || !from.has(stroke.toLowerCase()) || stroke.toLowerCase() === next.toLowerCase()) {
      return element;
    }
    changed = true;
    return { ...element, strokeColor: next };
  });
  return changed ? mapped : (elements as T[]);
}

function unsysCanvasStoredToolType(activeTool: unknown): string {
  if (typeof activeTool === "string") return activeTool.trim();
  if (activeTool && typeof activeTool === "object" && !Array.isArray(activeTool)) {
    const type = (activeTool as { type?: unknown }).type;
    if (typeof type === "string") return type.trim();
  }
  return "";
}

export function emptyUnsysCanvasScene(): UnsysCanvasScene {
  return { elements: [], appState: withUnsysCanvasGridAppState({}), files: {} };
}

/**
 * Excalidraw onChange includes in-progress editors. Restoring
 * `editingTextElement` with empty text hides bound labels and leaves the
 * container shape. Never persist these keys on a saved or opening scene.
 */
export const UNSYS_CANVAS_EPHEMERAL_APP_STATE_KEYS = [
  "editingTextElement",
  "newElement",
  "multiElement",
  "selectionElement",
  "resizingElement",
  "editingFrame",
  "editingGroupId",
  "croppingElementId",
  "isResizing",
  "isRotating",
  "isCropping",
  "isLoading",
  "cursorButton",
  "collaborators",
  "suggestedBinding",
  "contextMenu",
  "openMenu",
  "openPopup",
  "openDialog",
  "openSidebar",
  "toast",
  "searchMatches",
  "elementsToHighlight",
  "frameToHighlight",
  "activeEmbeddable",
  "snapLines",
  "originSnapOffset",
  "selectedElementsAreBeingDragged",
  "textToolHover",
] as const;

export function unsysCanvasPersistableAppState(
  appState: UnsysCanvasAppState | null | undefined,
): UnsysCanvasAppState {
  const rec = asRecord(appState);
  const next: Record<string, unknown> = { ...rec };
  for (const key of UNSYS_CANVAS_EPHEMERAL_APP_STATE_KEYS) {
    delete next[key];
  }
  delete next.collaborators;
  return next;
}

/**
 * Timer hit zero: clear learner work, then re-seed the original chapter
 * prompt as a single text element. Insights stay off-canvas.
 */
export const UNSYS_CANVAS_DEFAULT_APP_STATE_KEYS = [
  "gridModeEnabled",
  "zenModeEnabled",
  UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY,
  "gridSize",
  "viewBackgroundColor",
  "currentItemStrokeColor",
  "currentItemStrokeWidth",
  "currentItemFontFamily",
  "currentItemRoundness",
  "currentItemEndArrowhead",
] as const;

/** What survives an Excalidraw restoreAppState / updateScene round-trip. */
export function unsysCanvasAppStateKeepingDefaultKeys(
  appState: UnsysCanvasAppState | null | undefined,
): UnsysCanvasAppState {
  const rec = asRecord(appState);
  const kept: Record<string, unknown> = {};
  for (const key of UNSYS_CANVAS_DEFAULT_APP_STATE_KEYS) {
    if (key in rec) kept[key] = rec[key];
  }
  return withUnsysCanvasGridAppState(kept);
}

export function recordUnsysCanvasTimerResetChapter(
  resetChapterIds: readonly string[] | ReadonlySet<string> | null | undefined,
  chapterId: unknown,
): string[] {
  const id = String(chapterId ?? "").trim();
  const next: string[] = [];
  const seen = new Set<string>();
  const source =
    resetChapterIds instanceof Set
      ? resetChapterIds
      : (resetChapterIds ?? []);
  for (const row of source) {
    const key = String(row || "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    next.push(key);
  }
  if (id && !seen.has(id)) next.push(id);
  return next;
}

export function unsysCanvasTimerResetBlocksSeed(input: {
  chapterId?: unknown;
  resetChapterIds?: readonly string[] | ReadonlySet<string> | null;
  canvasTimerReset?: boolean | null;
}): boolean {
  if (input.canvasTimerReset === true) return true;
  const id = String(input.chapterId ?? "").trim();
  if (!id) return false;
  const ids = input.resetChapterIds
    ? Array.from(input.resetChapterIds)
    : [];
  return ids.some((row) => String(row || "").trim() === id);
}

export function unsysCanvasInitialSeedText(
  scene: UnsysCanvasScene | null | undefined,
): string {
  const live = serializeUnsysCanvasScene(scene).elements.filter((el) => !el.isDeleted);
  const seed = live.find(
    (el) => el.customData?.[UNSYS_CANVAS_CHAPTER_SEED_CUSTOM_DATA_KEY] === true,
  );
  return String(seed?.originalText || seed?.text || "").trim();
}

export function resetUnsysCanvasSceneOnTimerExpiry<T>(input: {
  scene?: UnsysCanvasScene | null;
  insights?: readonly T[] | null;
  chapterId?: unknown;
  seedText?: unknown;
  resetChapterIds?: readonly string[] | ReadonlySet<string> | null;
}): { scene: UnsysCanvasScene; insights: T[]; resetChapterIds: string[] } {
  const seedText =
    unsysCanvasInitialSeedText(input.scene) || String(input.seedText ?? "").trim();
  const empty = emptyUnsysCanvasScene();
  const seeded = seedUnsysChapterWorkCanvas(empty, {
    text: seedText || null,
    chapterId: String(input.chapterId ?? "").trim() || null,
  });
  return {
    scene: seeded.scene,
    insights: [...(input.insights ?? [])],
    resetChapterIds: recordUnsysCanvasTimerResetChapter(
      input.resetChapterIds,
      input.chapterId,
    ),
  };
}

function coerceElement(raw: unknown): UnsysCanvasElement | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const type = typeof rec.type === "string" ? rec.type : "";
  if (!type) return null;
  const id = typeof rec.id === "string" && rec.id.trim() ? rec.id : nextElementId("el");
  return normalizeUnsysCanvasLinearElement({
    ...rec,
    id,
    type,
    x: Number(rec.x) || 0,
    y: Number(rec.y) || 0,
    width: Number(rec.width) || 0,
    height: Number(rec.height) || 0,
    angle: Number(rec.angle) || 0,
    strokeColor: typeof rec.strokeColor === "string" ? rec.strokeColor : "#ffffff",
    backgroundColor: typeof rec.backgroundColor === "string" ? rec.backgroundColor : "transparent",
    fillStyle: typeof rec.fillStyle === "string" ? rec.fillStyle : "solid",
    strokeWidth: Number(rec.strokeWidth) || 2,
    strokeStyle: typeof rec.strokeStyle === "string" ? rec.strokeStyle : "solid",
    roughness: rec.roughness == null ? 1 : Number(rec.roughness) || 0,
    opacity: rec.opacity == null ? 100 : Number(rec.opacity) || 0,
    groupIds: Array.isArray(rec.groupIds) ? (rec.groupIds as string[]) : [],
    frameId: typeof rec.frameId === "string" ? rec.frameId : null,
    roundness: (rec.roundness as UnsysCanvasElement["roundness"]) ?? null,
    seed: Number(rec.seed) || 1,
    version: Number(rec.version) || 1,
    versionNonce: Number(rec.versionNonce) || 1,
    isDeleted: Boolean(rec.isDeleted),
    boundElements: Array.isArray(rec.boundElements) ? rec.boundElements : null,
    updated: Number(rec.updated) || Date.now(),
    link: typeof rec.link === "string" ? rec.link : null,
    locked: Boolean(rec.locked),
  });
}

/**
 * Restorable board snapshot for an XAI turn: elements + appState + files,
 * collaborators stripped (they do not survive JSON).
 */
export function serializeUnsysCanvasScene(
  scene: { elements?: unknown; appState?: unknown; files?: unknown } | null | undefined,
): UnsysCanvasScene {
  if (!scene || typeof scene !== "object") return emptyUnsysCanvasScene();
  const appState = unsysCanvasPersistableAppState(asRecord(scene.appState));
  const elements = Array.isArray(scene.elements)
    ? scene.elements.map(coerceElement).filter((el): el is UnsysCanvasElement => Boolean(el))
    : [];
  return {
    elements: cloneJson(elements),
    appState: cloneJson(withUnsysCanvasGridAppState(appState)),
    files: cloneJson(asRecord(scene.files)),
  };
}

/** Live Excalidraw apply payload: elements and binary files together. */
export function unsysCanvasLiveApply(
  scene: UnsysCanvasScene | null | undefined,
): { elements: UnsysCanvasElement[]; files: UnsysCanvasFiles } {
  const next = serializeUnsysCanvasScene(scene);
  return { elements: next.elements, files: next.files };
}

export function unsysCanvasMergeFiles(
  live: UnsysCanvasFiles | null | undefined,
  incoming: UnsysCanvasFiles | null | undefined,
): UnsysCanvasFiles {
  return { ...(live || {}), ...(incoming || {}) };
}

function measureText(text: string, fontSize: number, lineHeight: number): { width: number; height: number } {
  const wrapped = wrapUnsysCanvasText(text, UNSYS_CANVAS_TEXT_BOX_WIDTH, fontSize);
  const charW = Math.max(6, fontSize * 0.55);
  const longest = wrapped.text.split("\n").reduce((max, line) => Math.max(max, line.length), 0);
  const contentWidth = Math.max(96, Math.ceil(longest * charW));
  void lineHeight;
  return {
    width: Math.min(wrapped.width, contentWidth),
    height: wrapped.height,
  };
}

/** Word-wrap into a narrow text box so long replies are visible without a single long line. */
export function wrapUnsysCanvasText(
  text: string,
  maxWidth = UNSYS_CANVAS_TEXT_BOX_WIDTH,
  fontSize = DEFAULT_FONT_SIZE,
): { text: string; originalText: string; width: number; height: number; lineCount: number } {
  const originalText = String(text || "");
  const charW = Math.max(6, fontSize * 0.55);
  const maxChars = Math.max(12, Math.floor(maxWidth / charW));
  const paragraphs = originalText.replace(/\r\n/g, "\n").split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let current = "";
    const pushWord = (word: string) => {
      if (word.length <= maxChars) {
        current = current ? `${current} ${word}` : word;
        return;
      }
      if (current) {
        lines.push(current);
        current = "";
      }
      for (let i = 0; i < word.length; i += maxChars) {
        const chunk = word.slice(i, i + maxChars);
        if (i + maxChars < word.length) lines.push(chunk);
        else current = chunk;
      }
    };
    for (const word of words) {
      if (!current) {
        pushWord(word);
        continue;
      }
      if (`${current} ${word}`.length <= maxChars) {
        current = `${current} ${word}`;
        continue;
      }
      lines.push(current);
      current = "";
      pushWord(word);
    }
    if (current) lines.push(current);
  }
  const wrapped = lines.join("\n");
  const lineCount = Math.max(1, lines.length);
  return {
    text: wrapped,
    originalText,
    width: maxWidth,
    height: Math.max(fontSize, Math.ceil(lineCount * fontSize * DEFAULT_LINE_HEIGHT)),
    lineCount,
  };
}

function baseElement(
  type: string,
  skeleton: UnsysCanvasSkeleton,
  opts?: { regenerateIds?: boolean },
): UnsysCanvasElement {
  const regenerate = opts?.regenerateIds !== false;
  const id =
    !regenerate && typeof skeleton.id === "string" && skeleton.id.trim()
      ? skeleton.id
      : nextElementId(type.slice(0, 3));
  const now = Date.now();
  return {
    id,
    type,
    x: Number(skeleton.x) || 0,
    y: Number(skeleton.y) || 0,
    width: Number(skeleton.width) || DEFAULT_DIMENSION,
    height: Number(skeleton.height) || DEFAULT_DIMENSION,
    angle: Number(skeleton.angle) || 0,
    strokeColor:
      typeof skeleton.strokeColor === "string" ? skeleton.strokeColor : UNSYS_CANVAS_STROKE_COLOR,
    backgroundColor:
      typeof skeleton.backgroundColor === "string" ? skeleton.backgroundColor : "transparent",
    fillStyle: typeof skeleton.fillStyle === "string" ? skeleton.fillStyle : "solid",
    strokeWidth: Number(skeleton.strokeWidth) || 2,
    strokeStyle: typeof skeleton.strokeStyle === "string" ? skeleton.strokeStyle : "solid",
    roughness: skeleton.roughness == null ? 1 : Number(skeleton.roughness) || 0,
    opacity: skeleton.opacity == null ? 100 : Number(skeleton.opacity) || 0,
    groupIds: Array.isArray(skeleton.groupIds) ? (skeleton.groupIds as string[]) : [],
    frameId: typeof skeleton.frameId === "string" ? skeleton.frameId : null,
    roundness: (skeleton.roundness as UnsysCanvasElement["roundness"]) ?? null,
    seed: Number(skeleton.seed) || Math.floor(Math.random() * 2 ** 31),
    version: 1,
    versionNonce: Math.floor(Math.random() * 2 ** 31),
    isDeleted: false,
    boundElements: null,
    updated: now,
    link: typeof skeleton.link === "string" ? skeleton.link : null,
    locked: Boolean(skeleton.locked),
    customData: skeleton.customData ?? null,
  };
}

const UNSYS_CANVAS_LINEAR_TYPES = new Set(["arrow", "line"]);

/**
 * Excalidraw's LinearElementEditor requires `points[0] === [0, 0]`.
 * Shift x/y by the first point so the stroke stays on the board.
 */
export function normalizeUnsysCanvasLinearElement(
  el: UnsysCanvasElement,
): UnsysCanvasElement {
  if (!UNSYS_CANVAS_LINEAR_TYPES.has(el.type)) return el;
  const raw = Array.isArray(el.points) ? el.points : [];
  const points: number[][] = [];
  for (const point of raw) {
    if (!Array.isArray(point) || point.length < 2) continue;
    const x = Number(point[0]);
    const y = Number(point[1]);
    points.push([Number.isFinite(x) ? x : 0, Number.isFinite(y) ? y : 0]);
  }
  if (points.length < 2) {
    const width = Number(el.width) || DEFAULT_DIMENSION;
    const height = Number(el.height) || 0;
    points.length = 0;
    points.push([0, 0], [width, height]);
  }
  const ox = points[0]![0];
  const oy = points[0]![1];
  if (ox === 0 && oy === 0) {
    return points.length === raw.length ? el : { ...el, points };
  }
  const normalized = points.map((point, index) =>
    index === 0 ? [0, 0] : [point[0]! - ox, point[1]! - oy],
  );
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  for (const [px, py] of normalized) {
    minX = Math.min(minX, px!);
    minY = Math.min(minY, py!);
    maxX = Math.max(maxX, px!);
    maxY = Math.max(maxY, py!);
  }
  return {
    ...el,
    x: (Number(el.x) || 0) + ox,
    y: (Number(el.y) || 0) + oy,
    points: normalized,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function normalizeUnsysCanvasElements(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasElement[] {
  if (!elements?.length) return [];
  return elements.map(normalizeUnsysCanvasLinearElement);
}

/**
 * Shipped wrapper around Excalidraw `convertToExcalidrawElements`.
 * Turns skeletons into user-editable scene elements (`type: "text"` etc.).
 */
export function convertUnsysCanvasSkeletons(
  skeletons: UnsysCanvasSkeleton[] | null | undefined,
  opts?: { regenerateIds?: boolean },
): UnsysCanvasElement[] {
  if (!skeletons?.length) return [];
  const out: UnsysCanvasElement[] = [];
  for (const skeleton of skeletons) {
    if (!skeleton || typeof skeleton !== "object") continue;
    const type = unsysCanvasXaiShapeType(skeleton.type);
    if (!type) continue;
    if (type === "text") {
      const text = String(skeleton.text ?? skeleton.label?.text ?? "");
      const fontSize = Number(skeleton.fontSize) || DEFAULT_FONT_SIZE;
      const lineHeight = Number(skeleton.lineHeight) || DEFAULT_LINE_HEIGHT;
      const autoResize = skeleton.autoResize === true;
      const boxWidth = Number(skeleton.width) || UNSYS_CANVAS_TEXT_BOX_WIDTH;
      const wrapped = wrapUnsysCanvasText(text, boxWidth, fontSize);
      const el = baseElement("text", skeleton, opts);
      el.width = autoResize ? Number(skeleton.width) || wrapped.width : wrapped.width;
      el.height = Number(skeleton.height) || wrapped.height;
      el.text = autoResize ? text : wrapped.text;
      el.originalText = text;
      el.fontSize = fontSize;
      el.fontFamily = Number(skeleton.fontFamily) || UNSYS_CANVAS_FONT_FAMILY;
      el.textAlign = typeof skeleton.textAlign === "string" ? skeleton.textAlign : "left";
      el.verticalAlign = typeof skeleton.verticalAlign === "string" ? skeleton.verticalAlign : "top";
      el.containerId = null;
      el.autoResize = autoResize;
      el.lineHeight = lineHeight;
      out.push(el);
      continue;
    }
    if (type === "arrow" || type === "line") {
      const el = baseElement(type, skeleton, opts);
      const width = Number(skeleton.width) || DEFAULT_DIMENSION;
      const height = Number(skeleton.height) || 0;
      el.width = width;
      el.height = height;
      el.points = Array.isArray(skeleton.points)
        ? (skeleton.points as number[][])
        : [
            [0, 0],
            [width, height],
          ];
      if (type === "arrow") {
        el.endArrowhead =
          typeof skeleton.endArrowhead === "string" || skeleton.endArrowhead === null
            ? skeleton.endArrowhead
            : UNSYS_CANVAS_END_ARROWHEAD;
        el.startArrowhead =
          typeof skeleton.startArrowhead === "string" || skeleton.startArrowhead === null
            ? skeleton.startArrowhead
            : null;
      }
      out.push(normalizeUnsysCanvasLinearElement(el));
      continue;
    }
    if (type === "image") {
      const el = baseElement("image", skeleton, opts);
      el.fileId = typeof skeleton.fileId === "string" ? skeleton.fileId : "";
      el.scale = [1, 1];
      out.push(el);
      continue;
    }
    if (type === "freedraw") {
      const el = baseElement("freedraw", skeleton, opts);
      el.points = Array.isArray(skeleton.points) ? (skeleton.points as number[][]) : [[0, 0]];
      out.push(el);
      continue;
    }
    const el = baseElement(type, skeleton, opts);
    if (skeleton.label?.text) {
      const labelText = String(skeleton.label.text);
      const fontSize = DEFAULT_FONT_SIZE;
      const isNote = Boolean(el.customData?.[UNSYS_CANVAS_NOTE_CUSTOM_DATA_KEY]);
      const padX = isNote ? UNSYS_CANVAS_NOTE_PAD_X : 8;
      const padY = isNote ? UNSYS_CANVAS_NOTE_PAD_Y : 8;
      const innerWidth = Math.max(40, Number(el.width) - padX * 2);
      const wrapped = isNote ? wrapUnsysCanvasText(labelText, innerWidth, fontSize) : null;
      const metrics = wrapped ?? measureText(labelText, fontSize, DEFAULT_LINE_HEIGHT);
      const label = baseElement(
        "text",
        {
          type: "text",
          text: labelText,
          x: el.x + padX,
          y: el.y + padY,
        },
        opts,
      );
      label.width = metrics.width;
      label.height = metrics.height;
      label.text = wrapped ? wrapped.text : labelText;
      label.originalText = labelText;
      label.fontSize = fontSize;
      label.fontFamily = UNSYS_CANVAS_FONT_FAMILY;
      label.containerId = el.id;
      label.autoResize = !isNote;
      label.lineHeight = DEFAULT_LINE_HEIGHT;
      label.customData = el.customData ?? null;
      el.boundElements = [{ type: "text", id: label.id }];
      out.push(el, label);
      continue;
    }
    out.push(el);
  }
  return out;
}

/** Alias matching Excalidraw's public skeleton converter name. */
export const convertToExcalidrawElements = convertUnsysCanvasSkeletons;

export const UNSYS_CANVAS_NOTE_PAD_X = 16;
export const UNSYS_CANVAS_NOTE_PAD_Y = 12;

export function unsysCanvasContentBounds(
  elements: readonly (Pick<UnsysCanvasElement, "x" | "y" | "width" | "height"> & {
    isDeleted?: boolean;
  })[],
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const live = elements.filter((el) => !el.isDeleted);
  if (!live.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of live) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + (el.width || 0));
    maxY = Math.max(maxY, el.y + (el.height || 0));
  }
  return { minX, minY, maxX, maxY };
}

export function nextXaiTextOrigin(elements: readonly UnsysCanvasElement[]): { x: number; y: number } {
  const bounds = unsysCanvasContentBounds(elements);
  if (!bounds) return { x: TEXT_ORIGIN_X, y: TEXT_ORIGIN_Y };
  return { x: bounds.minX, y: bounds.maxY + TEXT_GAP_Y };
}

export function normalizeExtraSkeletons(raw: unknown): UnsysCanvasSkeleton[] {
  if (!Array.isArray(raw)) return [];
  const out: UnsysCanvasSkeleton[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as UnsysCanvasSkeleton;
    const type = unsysCanvasXaiShapeType(rec.type);
    if (!type) continue;
    if (type === "image" && typeof rec.fileId !== "string") continue;
    out.push({ ...rec, type });
  }
  return out;
}

export function unsysCanvasHasLiveElements(
  scene: UnsysCanvasScene | null | undefined,
): boolean {
  const elements = scene?.elements;
  if (!Array.isArray(elements) || elements.length === 0) return false;
  return elements.some((el) => Boolean(el && !el.isDeleted));
}

/**
 * Cheap live-element identity for pan/zoom skip. Excalidraw bumps
 * `version` / `versionNonce` on element edits; camera changes do not.
 */
export function unsysCanvasLiveVersionSignature(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): string {
  if (!elements?.length) return "";
  let out = "";
  for (const el of elements) {
    if (!el || el.isDeleted) continue;
    out += `${el.id}:${el.versionNonce ?? 0}:${el.version ?? 0};`;
  }
  return out;
}

/** Scene persist identity: live marks + file ids + bookmark items. Pan/zoom/hover/last-view do not change it. */
export function unsysCanvasPersistSignature(
  scene: {
    elements?: readonly UnsysCanvasElement[] | null;
    files?: Record<string, unknown> | null;
    appState?: unknown;
  } | null | undefined,
): string {
  const live = unsysCanvasLiveVersionSignature(scene?.elements);
  const files = scene?.files ? Object.keys(scene.files).sort().join(",") : "";
  return `${live}|${files}|${unsysCanvasBookmarkPersistFingerprint(scene?.appState)}`;
}

function unsysCanvasBookmarkPersistFingerprint(appState: unknown): string {
  const rec = asRecord(asRecord(appState).unsysCanvasBookmarks);
  const items = Array.isArray(rec.items) ? rec.items : [];
  const parts: string[] = [];
  for (const raw of items) {
    const row = asRecord(raw);
    const slot = Number(row.slot);
    if (!Number.isFinite(slot)) continue;
    parts.push(
      [
        slot,
        String(row.id || ""),
        String(row.name || ""),
        Number(row.scrollX) || 0,
        Number(row.scrollY) || 0,
        Number(row.zoom) || 1,
        String(row.elementId || ""),
        String(row.frameId || ""),
      ].join(":"),
    );
  }
  return parts.sort().join(",");
}

/**
 * Mount-only empty recovery. After the learner has cleared a live board,
 * do not paste the previous scene back.
 */
export function unsysCanvasShouldRestoreEmptyBoard(input: {
  liveNonDeletedCount: number;
  initialHasLive: boolean;
  userCleared?: boolean;
}): boolean {
  if (input.liveNonDeletedCount > 0) return false;
  if (!input.initialHasLive) return false;
  if (input.userCleared) return false;
  return true;
}

/** True when incoming is a user delete of a previously live board (not a mount wipe). */
export function unsysCanvasIncomingClearsLiveScene(
  current: UnsysCanvasScene | null | undefined,
  incoming: UnsysCanvasScene | null | undefined,
): boolean {
  if (!unsysCanvasHasLiveElements(current)) return false;
  if (unsysCanvasHasLiveElements(incoming)) return false;
  const elements = incoming?.elements;
  if (!Array.isArray(elements) || elements.length === 0) return false;
  return elements.some((el) => Boolean(el?.isDeleted));
}

export const BOARD_INSTRUCTION_NOTE_KEY = "boardInstructionNote" as const;
export const BOARD_INSTRUCTION_NOTE_LABEL = "Work";
/**
 * Stored light so the dark-canvas invert paints a dark card.
 * Ink stays the shared near-black stroke, which inverts to a light edge and type.
 */
export const BOARD_INSTRUCTION_NOTE_BODY_FILL = "#f4f4f5";
export const BOARD_INSTRUCTION_NOTE_HEADER_FILL = "#ffffff";
export const BOARD_INSTRUCTION_NOTE_HEADER_HEIGHT = 32;
const BOARD_NOTE_HEADER_HEIGHT = BOARD_INSTRUCTION_NOTE_HEADER_HEIGHT;
const BOARD_NOTE_PAD_X = 14;
const BOARD_NOTE_PAD_Y = 12;
const BOARD_NOTE_HEADER_FONT = 14;

/** Header copy for an xAI/command note. Chapter seed stays "Work". */
export function unsysCanvasNoteLabel(kind?: string | null): string {
  switch (String(kind || "").trim().toLowerCase()) {
    case "ask":
      return "Ask";
    case "answer":
      return "Answer";
    case "draw":
    case "do":
    case "run":
      return "Do/run";
    case "simplify":
      return "Simplify";
    case "pretty":
      return "Pretty";
    case "concepts":
      return "Concepts";
    case "define":
      return "Define";
    case "check":
      return "Check";
    case "selective-compress":
      return "Compress";
    case "refactor":
      return "Refactor";
    case "suggest-insight":
      return "Insight";
    case "clear-overlaps":
    case "declutter":
      return "Layout";
    case "focus":
      return "Focus";
    case "next":
      return "Next";
    case "breakdown":
    case "subdivide":
      return "Subdivide";
    case "dictate":
      return "Dictate";
    case "connect":
      return "Connect";
    case "poke":
      return "Stress-test";
    case "lens-first-principles":
      return "First principles";
    case "lens-steelman":
      return "Steelman";
    case "lens-falsify":
      return "Falsify";
    case "lens-example":
      return "Example";
    case "crystallize":
      return "Anchor";
    case "unpack":
      return "Unpack";
    case "fork-ghosts":
      return "Fork";
    case "distill-seed":
      return "Seed";
    case "tension-probe":
      return "Probe";
    default:
      return BOARD_INSTRUCTION_NOTE_LABEL;
  }
}

export type UnsysCanvasNoteElementIds = {
  body?: string;
  header?: string;
  text?: string;
  label?: string;
  group?: string;
};

/** Stable ids so a second seed/paste of the same chapter note is a no-op. */
export function unsysCanvasChapterSeedElementIds(
  chapterId?: string | null,
): Required<UnsysCanvasNoteElementIds> {
  const key = resolveUnsysChapterContextKey(chapterId).replace(/[^a-zA-Z0-9_-]/g, "") || "session";
  return {
    body: `unsys-seed-${key}-body`,
    header: `unsys-seed-${key}-header`,
    text: `unsys-seed-${key}-text`,
    label: `unsys-seed-${key}-label`,
    group: `unsys-seed-${key}-grp`,
  };
}

export function unsysCanvasHasChapterSeed(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): boolean {
  return (elements ?? []).some(
    (el) => Boolean(el) && !el.isDeleted && el.customData?.[UNSYS_CANVAS_CHAPTER_SEED_CUSTOM_DATA_KEY] === true,
  );
}

/**
 * Instruction on the board is a work card: header bar + body bar stacked,
 * each with its own bound text. One full-card rectangle plus unbound copy
 * gets pulled apart by overlap settle and by Excalidraw bind-on-restore.
 */
export function boardInstructionNoteElements(input: {
  text: string;
  x: number;
  y: number;
  textWidth: number;
  label?: string | null;
  fontSize?: number;
  textCustomData?: Record<string, unknown> | null;
  bodyCustomData?: Record<string, unknown> | null;
  headerCustomData?: Record<string, unknown> | null;
  locked?: boolean;
  textId?: string;
  elementIds?: UnsysCanvasNoteElementIds | null;
  /** Empty body still draws the card (live dictate). */
  allowEmpty?: boolean;
  /**
   * Two or more pieces: the body is a stack of piece rectangles, each with
   * its own bound text, all in the card's group. Each piece keeps its source
   * in customData so a copy renders and edits like the original.
   */
  pieces?: readonly string[] | null;
}): { elements: UnsysCanvasElement[]; width: number; height: number } {
  const text = String(input.text || "").trim();
  if (!text && !input.allowEmpty) return { elements: [], width: 0, height: 0 };
  const pieces = (input.pieces ?? []).map((piece) => String(piece || "").trim()).filter(Boolean);
  if (pieces.length >= 2) return boardInstructionPieceNoteElements({ ...input, pieces });
  const title = String(input.label || "").trim() || BOARD_INSTRUCTION_NOTE_LABEL;
  const fontSize = Number(input.fontSize) || DEFAULT_FONT_SIZE;
  const textWidth = Math.max(96, Number(input.textWidth) || UNSYS_CANVAS_TEXT_BOX_WIDTH);
  const wrapped = wrapUnsysCanvasText(text || " ", textWidth, fontSize);
  const width = wrapped.width + BOARD_NOTE_PAD_X * 2;
  const bodyHeight = BOARD_NOTE_PAD_Y + wrapped.height + BOARD_NOTE_PAD_Y;
  const height = BOARD_NOTE_HEADER_HEIGHT + bodyHeight;
  const locked = input.locked === true;
  const x = input.x;
  const y = input.y;
  const bodyY = y + BOARD_NOTE_HEADER_HEIGHT;
  const kind = (
    data: Record<string, unknown> | null | undefined,
    part: "body" | "header" | "text" | "label",
  ) => ({
    ...(data ?? {}),
    [BOARD_INSTRUCTION_NOTE_KEY]: part,
  });
  const headerSource = input.headerCustomData ?? input.bodyCustomData;
  const ids = input.elementIds ?? {};
  const textId = input.textId || ids.text;
  const regenerateIds = !textId && !ids.body && !ids.header && !ids.label && !ids.group;
  const groupId = ids.group || nextElementId("grp");
  const converted = convertToExcalidrawElements(
    [
      {
        type: "rectangle",
        id: ids.body,
        x,
        y: bodyY,
        width,
        height: bodyHeight,
        strokeColor: UNSYS_CANVAS_STROKE_COLOR,
        backgroundColor: boardNoteBodyFill(text),
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        locked,
        groupIds: [groupId],
        customData: kind(input.bodyCustomData, "body"),
      },
      {
        type: "rectangle",
        id: ids.header,
        x,
        y,
        width,
        height: BOARD_NOTE_HEADER_HEIGHT,
        strokeColor: UNSYS_CANVAS_STROKE_COLOR,
        backgroundColor: BOARD_INSTRUCTION_NOTE_HEADER_FILL,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
        locked,
        groupIds: [groupId],
        customData: kind(headerSource, "header"),
      },
      {
        type: "text",
        id: textId,
        text: text || " ",
        x: x + BOARD_NOTE_PAD_X,
        y: bodyY + BOARD_NOTE_PAD_Y,
        width: wrapped.width,
        fontSize,
        textAlign: "left",
        verticalAlign: "top",
        strokeColor: UNSYS_CANVAS_STROKE_COLOR,
        autoResize: false,
        locked,
        groupIds: [groupId],
        customData: kind(input.textCustomData ?? input.bodyCustomData, "text"),
      },
      {
        type: "text",
        id: ids.label,
        text: title,
        x: x + BOARD_NOTE_PAD_X,
        y: y + 8,
        width: wrapped.width,
        fontSize: BOARD_NOTE_HEADER_FONT,
        textAlign: "left",
        verticalAlign: "middle",
        strokeColor: UNSYS_CANVAS_STROKE_COLOR,
        autoResize: false,
        locked,
        groupIds: [groupId],
        customData: kind(headerSource, "label"),
      },
    ],
    { regenerateIds },
  );
  const body = converted.find((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body");
  const header = converted.find((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "header");
  const bodyText = converted.find((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "text");
  const label = converted.find((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "label");
  if (body && bodyText) {
    bodyText.containerId = body.id;
    bodyText.verticalAlign = "top";
    bodyText.textAlign = "left";
    body.boundElements = [{ type: "text", id: bodyText.id }];
  }
  if (header && label) {
    label.containerId = header.id;
    label.verticalAlign = "middle";
    label.textAlign = "left";
    header.boundElements = [{ type: "text", id: label.id }];
  }
  if (bodyText && !text) {
    bodyText.text = "";
    bodyText.originalText = "";
  }
  return { elements: converted, width, height };
}

/** A piece that is one display-math block renders taller than a text line. */
const BOARD_NOTE_DISPLAY_MATH = /^\s*(?:\$\$[\s\S]+\$\$|\\\[[\s\S]+\\\])\s*$/;

/**
 * KaTeX paints under Excalidraw's canvases, so a solid body fill would hide
 * it. Bodies whose text has math stay unfilled.
 */
function boardNoteBodyFill(text: string): string {
  return unsysCanvasTextHasLatex(text) ? "transparent" : BOARD_INSTRUCTION_NOTE_BODY_FILL;
}

/** customData key on each piece of a split reply. Mirrors work-canvas-fragments. */
const BOARD_NOTE_PIECE_KEY = "unsysCanvasPiece";

/** Card whose body is a stack of pieces (see `pieces` on boardInstructionNoteElements). */
function boardInstructionPieceNoteElements(input: {
  x: number;
  y: number;
  textWidth: number;
  label?: string | null;
  fontSize?: number;
  textCustomData?: Record<string, unknown> | null;
  bodyCustomData?: Record<string, unknown> | null;
  headerCustomData?: Record<string, unknown> | null;
  locked?: boolean;
  pieces: readonly string[];
}): { elements: UnsysCanvasElement[]; width: number; height: number } {
  const title = String(input.label || "").trim() || BOARD_INSTRUCTION_NOTE_LABEL;
  const fontSize = Number(input.fontSize) || DEFAULT_FONT_SIZE;
  const textWidth = Math.max(96, Number(input.textWidth) || UNSYS_CANVAS_TEXT_BOX_WIDTH);
  const wraps = input.pieces.map((piece) => wrapUnsysCanvasText(piece, textWidth, fontSize));
  const innerWidth = Math.max(...wraps.map((wrap) => wrap.width));
  const width = innerWidth + BOARD_NOTE_PAD_X * 2;
  const locked = input.locked === true;
  const groupId = nextElementId("grp");
  const kind = (
    data: Record<string, unknown> | null | undefined,
    part: "body" | "header" | "text" | "label",
  ) => ({
    ...(data ?? {}),
    [BOARD_INSTRUCTION_NOTE_KEY]: part,
  });
  const headerSource = input.headerCustomData ?? input.bodyCustomData;
  const skeletons: UnsysCanvasSkeleton[] = [];
  let cursorY = input.y + BOARD_NOTE_HEADER_HEIGHT;
  wraps.forEach((wrap, index) => {
    const piece = input.pieces[index]!;
    const textHeight = BOARD_NOTE_DISPLAY_MATH.test(piece)
      ? Math.max(wrap.height, Math.ceil(fontSize * 2.8))
      : wrap.height;
    const pieceHeight = BOARD_NOTE_PAD_Y + textHeight + BOARD_NOTE_PAD_Y;
    skeletons.push(
      {
        type: "rectangle",
        x: input.x,
        y: cursorY,
        width,
        height: pieceHeight,
        strokeColor: UNSYS_CANVAS_STROKE_COLOR,
        backgroundColor: boardNoteBodyFill(piece),
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        locked,
        groupIds: [groupId],
        customData: kind(input.bodyCustomData, "body"),
      },
      {
        type: "text",
        text: piece,
        x: input.x + BOARD_NOTE_PAD_X,
        y: cursorY + BOARD_NOTE_PAD_Y,
        width: innerWidth,
        height: textHeight,
        fontSize,
        textAlign: "left",
        verticalAlign: "top",
        strokeColor: UNSYS_CANVAS_STROKE_COLOR,
        autoResize: false,
        locked,
        groupIds: [groupId],
        customData: kind(input.textCustomData ?? input.bodyCustomData, "text"),
      },
    );
    cursorY += pieceHeight;
  });
  skeletons.push(
    {
      type: "rectangle",
      x: input.x,
      y: input.y,
      width,
      height: BOARD_NOTE_HEADER_HEIGHT,
      strokeColor: UNSYS_CANVAS_STROKE_COLOR,
      backgroundColor: BOARD_INSTRUCTION_NOTE_HEADER_FILL,
      fillStyle: "solid",
      strokeWidth: 1,
      roughness: 0,
      locked,
      groupIds: [groupId],
      customData: kind(headerSource, "header"),
    },
    {
      type: "text",
      text: title,
      x: input.x + BOARD_NOTE_PAD_X,
      y: input.y + 8,
      width: innerWidth,
      fontSize: BOARD_NOTE_HEADER_FONT,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: UNSYS_CANVAS_STROKE_COLOR,
      autoResize: false,
      locked,
      groupIds: [groupId],
      customData: kind(headerSource, "label"),
    },
  );
  const converted = convertToExcalidrawElements(skeletons, { regenerateIds: true });
  const count = input.pieces.length;
  for (let index = 0; index < count; index += 1) {
    const body = converted[index * 2];
    const bodyText = converted[index * 2 + 1];
    if (!body || !bodyText) continue;
    bodyText.containerId = body.id;
    bodyText.verticalAlign = "top";
    bodyText.textAlign = "left";
    body.boundElements = [{ type: "text", id: bodyText.id }];
    const source = input.pieces[index]!;
    for (const el of [body, bodyText]) {
      el.customData = {
        ...(el.customData ?? {}),
        [BOARD_NOTE_PIECE_KEY]: { source, index, count, origin: el.id },
      };
    }
  }
  const header = converted[count * 2];
  const label = converted[count * 2 + 1];
  if (header && label) {
    label.containerId = header.id;
    label.verticalAlign = "middle";
    label.textAlign = "left";
    header.boundElements = [{ type: "text", id: label.id }];
  }
  return { elements: converted, width, height: cursorY - input.y };
}

/**
 * First open of a chapter board: place the chapter prompt as a note.
 * No-op when the board already has work.
 */
export function seedUnsysChapterWorkCanvas(
  scene: UnsysCanvasScene | null | undefined,
  input: {
    text?: string | null;
    chapterId?: string | null;
    resetChapterIds?: readonly string[] | ReadonlySet<string> | null;
    canvasTimerReset?: boolean | null;
  },
): { scene: UnsysCanvasScene; seeded: boolean } {
  const current = serializeUnsysCanvasScene(scene);
  const text = String(input.text || "").trim();
  if (!text) return { scene: current, seeded: false };
  if (unsysCanvasHasLiveElements(current)) return { scene: current, seeded: false };
  if (unsysCanvasHasChapterSeed(current.elements)) return { scene: current, seeded: false };
  if (
    unsysCanvasTimerResetBlocksSeed({
      chapterId: input.chapterId,
      resetChapterIds: input.resetChapterIds,
      canvasTimerReset: input.canvasTimerReset,
    })
  ) {
    return { scene: current, seeded: false };
  }
  const origin = nextXaiTextOrigin(current.elements);
  const chapterId = resolveUnsysChapterContextKey(input.chapterId);
  const elementIds = unsysCanvasChapterSeedElementIds(chapterId);
  const note = boardInstructionNoteElements({
    text,
    x: origin.x,
    y: origin.y,
    textWidth: UNSYS_CANVAS_TEXT_BOX_WIDTH,
    textId: elementIds.text,
    elementIds,
    textCustomData: {
      [UNSYS_CANVAS_CHAPTER_SEED_CUSTOM_DATA_KEY]: true,
      chapterId,
      author: "chapter",
    },
    bodyCustomData: {
      chapterId,
      author: "chapter",
    },
  });
  if (!note.elements.length) return { scene: current, seeded: false };
  return {
    scene: {
      elements: [...current.elements, ...note.elements],
      appState: current.appState,
      files: current.files,
    },
    seeded: true,
  };
}

export function writeUnsysChapterWorkCanvas(
  store: {
    write: (chapterId: string | null | undefined, update: { whiteboardSceneData: UnsysCanvasScene }) => unknown;
  },
  chapterId: string,
  scene: UnsysCanvasScene | null | undefined,
): void {
  store.write(chapterId, { whiteboardSceneData: serializeUnsysCanvasScene(scene) });
}

export function readUnsysChapterWorkCanvas(
  store: {
    read: (chapterId?: string | null) => { whiteboardSceneData?: UnsysCanvasScene | null };
  },
  chapterId: string,
): UnsysCanvasScene {
  return serializeUnsysCanvasScene(store.read(chapterId).whiteboardSceneData);
}

/** Restore a stored scene after the chapter is no longer the live focus (chapter done). */
export function restoreUnsysChapterWorkCanvas(
  live: Record<string, { whiteboardSceneData?: UnsysCanvasScene | null } | undefined>,
  cold: Record<string, { whiteboardSceneData?: UnsysCanvasScene | null } | undefined>,
  chapterId: string,
): UnsysCanvasScene {
  const focused = readUnsysFocusedChapterWorkspace(
    live as Parameters<typeof readUnsysFocusedChapterWorkspace>[0],
    cold as Parameters<typeof readUnsysFocusedChapterWorkspace>[1],
    chapterId,
  );
  return serializeUnsysCanvasScene(
    unsysCanvasChapterCanvasInitialScene(focused) as UnsysCanvasScene | null,
  );
}

export function createUnsysCanvasChapterStore() {
  return createUnsysSessionContextStore();
}

export type UnsysCanvasSceneByChapter = Record<
  string,
  UnsysCanvasScene | null | undefined
>;

export type UnsysCanvasTurnScenePickInput = {
  targetChapterId: string | null | undefined;
  focusedChapterId: string | null | undefined;
  liveSceneByChapter?: UnsysCanvasSceneByChapter | null;
  coldSceneByChapter?: UnsysCanvasSceneByChapter | null;
  focusedSceneRef?: { current: UnsysCanvasScene | null | undefined } | null;
};

export type UnsysCanvasTurnScenePick = {
  chapterId: string;
  sceneToSend: UnsysCanvasScene;
  applyLive: boolean;
};

function sceneAt(
  map: UnsysCanvasSceneByChapter | null | undefined,
  chapterId: string,
): UnsysCanvasScene | null | undefined {
  if (!map) return null;
  if (Object.prototype.hasOwnProperty.call(map, chapterId)) return map[chapterId];
  return undefined;
}

/**
 * Pick the one live board. A second chapter id does not select another scene.
 * The reply always applies to that board.
 */
export function pickUnsysCanvasTurnScene(
  input: UnsysCanvasTurnScenePickInput,
): UnsysCanvasTurnScenePick {
  const focusedId = resolveUnsysChapterContextKey(input.focusedChapterId);
  const sessionScene =
    sceneAt(input.liveSceneByChapter, UNSYS_SESSION_GLOBAL_CONTEXT_KEY) ??
    sceneAt(input.coldSceneByChapter, UNSYS_SESSION_GLOBAL_CONTEXT_KEY);
  const raw =
    input.focusedSceneRef?.current ??
    sceneAt(input.liveSceneByChapter, focusedId) ??
    sceneAt(input.coldSceneByChapter, focusedId) ??
    sessionScene;
  return {
    chapterId: focusedId,
    applyLive: true,
    sceneToSend: serializeUnsysCanvasScene(raw),
  };
}

export function unsysCanvasScenesFromWorkspaces(
  map:
    | Record<string, { whiteboardSceneData?: UnsysCanvasScene | null } | undefined>
    | null
    | undefined,
): UnsysCanvasSceneByChapter {
  const out: UnsysCanvasSceneByChapter = {};
  if (!map) return out;
  for (const [id, row] of Object.entries(map)) {
    out[id] = row?.whiteboardSceneData ?? null;
  }
  return out;
}

export function unsysCanvasSceneForTurn(
  scene: UnsysCanvasScene | null | undefined,
): UnsysCanvasScene {
  return serializeUnsysCanvasScene(scene);
}

/** Live (non-deleted) elements whose ids are in the selection list. */
export function unsysCanvasSelectedLive(
  scene: UnsysCanvasScene,
  selected: readonly { id?: string | null; isDeleted?: boolean }[] | null | undefined,
): UnsysCanvasElement[] {
  const ids = new Set<string>();
  for (const el of selected ?? []) {
    if (!el || el.isDeleted) continue;
    const id = String(el.id || "").trim();
    if (id) ids.add(id);
  }
  if (!ids.size) return [];
  return scene.elements.filter((el) => ids.has(el.id) && !el.isDeleted);
}
