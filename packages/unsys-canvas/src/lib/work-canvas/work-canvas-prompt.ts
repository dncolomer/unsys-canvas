/**
 * Persistent prompt box: selection context, keep-question preference,
 * and deterministic placement of the question/answer notes.
 */
import { unsysCanvasBoxEdgePoint } from "@/lib/work-canvas/work-canvas-fragments";
import {
  unsysCanvasMarkRect,
  unsysCanvasNormalizedRect,
  unsysCanvasPositiveAreaOverlap,
  type UnsysCanvasRect,
  type UnsysCanvasRectSource,
} from "@/lib/work-canvas/work-canvas-geometry";
import { unsysCanvasOriginCenteredOn } from "@/lib/work-canvas/work-canvas-chrome";
import { unsysCanvasXaiNoteElements } from "@/lib/work-canvas/work-canvas-place";
import {
  BOARD_INSTRUCTION_NOTE_KEY,
  TEXT_ORIGIN_X,
  TEXT_ORIGIN_Y,
  UNSYS_CANVAS_END_ARROWHEAD,
  convertToExcalidrawElements,
  serializeUnsysCanvasScene,
  unsysCanvasContentBounds,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas-scene";
import { unsysCanvasElementSearchText } from "@/lib/work-canvas/work-canvas-search";

export const UNSYS_CANVAS_PROMPT_GAP = 28;
export const UNSYS_CANVAS_KEEP_QUESTION_STORAGE_KEY = "unsys-canvas.keepQuestionOnCanvas";
export const UNSYS_CANVAS_KEEP_QUESTION_LABEL = "Keep question on canvas";
export const UNSYS_CANVAS_PROMPT_RUN_LABEL = "Run";
export const UNSYS_CANVAS_PROMPT_PLACEHOLDER = "Ask about the selection, or the board…";
export const UNSYS_CANVAS_PROMPT_BOARD_CHIP = "Asking about the board";
export const UNSYS_CANVAS_PROMPT_QUESTION_LABEL = "Question";
export const UNSYS_CANVAS_PROMPT_ANSWER_LABEL = "Answer";
export const UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY = "unsysCanvasPrompt";
export const UNSYS_CANVAS_PROMPT_FOCUS_SHORTCUT = "/";
export const UNSYS_CANVAS_PROMPT_MIC_SHORTCUT = "m";

export type UnsysCanvasPromptSlot = "right" | "below" | "center";

export type UnsysCanvasPromptContext = {
  label: string;
  ids: string[];
  kind: "selection" | "board";
};

export function readUnsysCanvasKeepQuestionOnCanvas(
  storage?: Pick<Storage, "getItem"> | null,
): boolean {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return true;
  try {
    const raw = store.getItem(UNSYS_CANVAS_KEEP_QUESTION_STORAGE_KEY);
    if (raw == null) return true;
    return raw !== "0" && raw !== "false";
  } catch {
    return true;
  }
}

export function writeUnsysCanvasKeepQuestionOnCanvas(
  value: boolean,
  storage?: Pick<Storage, "setItem"> | null,
): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(UNSYS_CANVAS_KEEP_QUESTION_STORAGE_KEY, value ? "1" : "0");
  } catch {
    // Quota / private mode.
  }
}

function shortLabel(text: string, max = 36): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function promptUnits(selected: readonly UnsysCanvasElement[]): UnsysCanvasElement[][] {
  const live = selected.filter((el) => el && !el.isDeleted && el.type !== "arrow" && el.type !== "line");
  const byId = new Map(live.map((el) => [el.id, el]));
  const used = new Set<string>();
  const units: UnsysCanvasElement[][] = [];
  const take = (el: UnsysCanvasElement) => {
    if (used.has(el.id)) return;
    used.add(el.id);
    const group = [el];
    if (typeof el.containerId === "string" && byId.has(el.containerId)) {
      const host = byId.get(el.containerId)!;
      if (!used.has(host.id)) {
        used.add(host.id);
        group.unshift(host);
      }
    }
    const bound = Array.isArray(el.boundElements) ? el.boundElements : [];
    for (const entry of bound) {
      if (!entry || typeof entry !== "object") continue;
      const rec = entry as { id?: unknown; type?: unknown };
      const id = typeof rec.id === "string" ? rec.id : "";
      const member = id ? byId.get(id) : null;
      if (member && !used.has(member.id)) {
        used.add(member.id);
        group.push(member);
      }
    }
    for (const groupId of el.groupIds ?? []) {
      if (!groupId) continue;
      for (const other of live) {
        if (used.has(other.id)) continue;
        if ((other.groupIds ?? []).includes(groupId)) {
          used.add(other.id);
          group.push(other);
        }
      }
    }
    units.push(group);
  };
  for (const el of live) take(el);
  return units;
}

function unitLabel(unit: readonly UnsysCanvasElement[]): string {
  for (const el of unit) {
    const text = unsysCanvasElementSearchText(el);
    if (text) return shortLabel(text);
  }
  return "";
}

export function unsysCanvasPromptContext(
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasPromptContext {
  const units = promptUnits(selectedElements ?? []);
  const ids = units.flatMap((unit) => unit.map((el) => el.id).filter(Boolean));
  if (!units.length) {
    return { label: UNSYS_CANVAS_PROMPT_BOARD_CHIP, ids: [], kind: "board" };
  }
  if (units.length === 1) {
    const text = unitLabel(units[0]!);
    return {
      label: text ? shortLabel(text) : "Asking about 1 item",
      ids,
      kind: "selection",
    };
  }
  return {
    label: `Asking about ${units.length} items`,
    ids,
    kind: "selection",
  };
}

function obstacleRects(
  elements: readonly UnsysCanvasRectSource[] | null | undefined,
): UnsysCanvasRect[] {
  return (elements ?? [])
    .map((el) => unsysCanvasMarkRect(el) ?? unsysCanvasNormalizedRect(el))
    .filter((rect): rect is UnsysCanvasRect => Boolean(rect));
}

function slotFree(
  origin: { x: number; y: number },
  box: { width: number; height: number },
  obstacles: readonly UnsysCanvasRect[],
): boolean {
  const next = {
    minX: origin.x,
    minY: origin.y,
    maxX: origin.x + box.width,
    maxY: origin.y + box.height,
  };
  return !obstacles.some((rect) => unsysCanvasPositiveAreaOverlap(next, rect));
}

/**
 * Right of the selection if that slot is free, otherwise below it.
 * With no selection, the viewport center (or the default origin).
 */
export function unsysCanvasPromptPlacement(input: {
  selection?: readonly UnsysCanvasRectSource[] | null;
  box: { width: number; height: number };
  obstacles?: readonly UnsysCanvasRectSource[] | null;
  viewportCenter?: { x: number; y: number } | null;
  gap?: number;
}): { x: number; y: number; slot: UnsysCanvasPromptSlot } {
  const boxW = Math.max(1, Number(input.box.width) || 1);
  const boxH = Math.max(1, Number(input.box.height) || 1);
  const gap = Number(input.gap) > 0 ? Number(input.gap) : UNSYS_CANVAS_PROMPT_GAP;
  const bounds = unsysCanvasContentBounds(input.selection ?? []);
  if (!bounds) {
    const center = input.viewportCenter;
    if (center && Number.isFinite(center.x) && Number.isFinite(center.y)) {
      const origin = unsysCanvasOriginCenteredOn(center, { width: boxW, height: boxH });
      return { x: origin.x, y: origin.y, slot: "center" };
    }
    return { x: TEXT_ORIGIN_X, y: TEXT_ORIGIN_Y, slot: "center" };
  }
  const obstacles = obstacleRects(input.obstacles);
  const right = { x: Math.round(bounds.maxX + gap), y: Math.round(bounds.minY) };
  if (slotFree(right, { width: boxW, height: boxH }, obstacles)) {
    return { ...right, slot: "right" };
  }
  const below = { x: Math.round(bounds.minX), y: Math.round(bounds.maxY + gap) };
  return { ...below, slot: "below" };
}

export function unsysCanvasPromptNoteHost(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasElement | null {
  const live = (elements ?? []).filter((el) => el && !el.isDeleted);
  const body = live.find(
    (el) => el.type === "rectangle" && el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body",
  );
  return body ?? live.find((el) => el.type !== "arrow" && el.type !== "line") ?? live[0] ?? null;
}

function boxOf(el: UnsysCanvasElement): { x: number; y: number; width: number; height: number } {
  const rect = unsysCanvasNormalizedRect(el) ?? unsysCanvasMarkRect(el);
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

function closestHost(
  hosts: readonly UnsysCanvasElement[],
  target: { x: number; y: number },
): UnsysCanvasElement | null {
  let best: { el: UnsysCanvasElement; dist: number } | null = null;
  for (const el of hosts) {
    if (!el || el.isDeleted || el.type === "arrow" || el.type === "line") continue;
    const box = boxOf(el);
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const dist = Math.hypot(cx - target.x, cy - target.y);
    if (!best || dist < best.dist) best = { el, dist };
  }
  return best?.el ?? null;
}

function bindPromptArrow(arrow: UnsysCanvasElement, start: UnsysCanvasElement, end: UnsysCanvasElement) {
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

function promptArrow(
  from: UnsysCanvasElement,
  to: UnsysCanvasElement,
  turnId: string,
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
      customData: { [UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY]: "arrow", turnId },
    },
  ]);
  if (!arrow) return null;
  bindPromptArrow(arrow, from, to);
  return arrow;
}

function placeNote(input: {
  scene: UnsysCanvasScene;
  text: string;
  label: string;
  role: "question" | "answer";
  turnId: string;
  near: readonly UnsysCanvasRectSource[];
  bindFrom: readonly UnsysCanvasElement[];
  viewportCenter?: { x: number; y: number } | null;
}): {
  scene: UnsysCanvasScene;
  host: UnsysCanvasElement | null;
  elements: UnsysCanvasElement[];
  slot: UnsysCanvasPromptSlot;
} {
  const text = String(input.text || "").trim();
  if (!text) {
    return { scene: input.scene, host: null, elements: [], slot: "center" };
  }
  const measured = unsysCanvasXaiNoteElements({
    text,
    x: 0,
    y: 0,
    label: input.label,
    customData: { [UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY]: input.role, turnId: input.turnId },
    split: input.role === "answer",
  });
  if (!measured.elements.length) {
    return { scene: input.scene, host: null, elements: [], slot: "center" };
  }
  const placement = unsysCanvasPromptPlacement({
    selection: input.near,
    box: { width: measured.width, height: measured.height },
    obstacles: input.scene.elements.filter((el) => !el.isDeleted),
    viewportCenter: input.viewportCenter,
  });
  const placed = unsysCanvasXaiNoteElements({
    text,
    x: placement.x,
    y: placement.y,
    label: input.label,
    customData: { [UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY]: input.role, turnId: input.turnId },
    split: input.role === "answer",
  });
  const host = unsysCanvasPromptNoteHost(placed.elements);
  const extra: UnsysCanvasElement[] = [];
  if (host) {
    const from = closestHost(input.bindFrom, {
      x: host.x + (host.width || 0) / 2,
      y: host.y + (host.height || 0) / 2,
    });
    if (from) {
      const arrow = promptArrow(from, host, input.turnId);
      if (arrow) extra.push(arrow);
    }
  }
  return {
    scene: {
      ...input.scene,
      elements: [...input.scene.elements, ...placed.elements, ...extra],
    },
    host,
    elements: [...placed.elements, ...extra],
    slot: placement.slot,
  };
}

function liveSelected(
  scene: UnsysCanvasScene,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasElement[] {
  const ids = new Set(
    (selectedElements ?? []).filter((el) => el && !el.isDeleted).map((el) => el.id),
  );
  if (!ids.size) return [];
  return scene.elements.filter((el) => ids.has(el.id) && !el.isDeleted);
}

export function placeUnsysCanvasPromptQuestion(input: {
  scene: UnsysCanvasScene | null | undefined;
  text: string;
  selectedElements?: readonly UnsysCanvasElement[] | null;
  viewportCenter?: { x: number; y: number } | null;
  turnId?: string | null;
}): {
  scene: UnsysCanvasScene;
  host: UnsysCanvasElement | null;
  elements: UnsysCanvasElement[];
  slot: UnsysCanvasPromptSlot;
} {
  const scene = serializeUnsysCanvasScene(input.scene);
  const selected = liveSelected(scene, input.selectedElements);
  const turnId = String(input.turnId || `prompt-${Date.now()}`);
  return placeNote({
    scene,
    text: input.text,
    label: UNSYS_CANVAS_PROMPT_QUESTION_LABEL,
    role: "question",
    turnId,
    near: selected,
    bindFrom: selected,
    viewportCenter: input.viewportCenter,
  });
}

export function placeUnsysCanvasPromptAnswer(input: {
  scene: UnsysCanvasScene | null | undefined;
  text: string;
  selectedElements?: readonly UnsysCanvasElement[] | null;
  bindFrom?: readonly UnsysCanvasElement[] | null;
  viewportCenter?: { x: number; y: number } | null;
  turnId?: string | null;
}): {
  scene: UnsysCanvasScene;
  host: UnsysCanvasElement | null;
  elements: UnsysCanvasElement[];
  slot: UnsysCanvasPromptSlot;
} {
  const scene = serializeUnsysCanvasScene(input.scene);
  const selected = liveSelected(scene, input.selectedElements);
  const bindFrom = liveSelected(scene, input.bindFrom ?? selected);
  const turnId = String(input.turnId || `prompt-${Date.now()}`);
  const near = bindFrom.length ? bindFrom : selected;
  return placeNote({
    scene,
    text: input.text,
    label: UNSYS_CANVAS_PROMPT_ANSWER_LABEL,
    role: "answer",
    turnId,
    near,
    bindFrom,
    viewportCenter: input.viewportCenter,
  });
}

/**
 * Place the prompt turn: optional question bound to the selection, then the
 * answer bound to the question (or to the selection when the question is off).
 */
export function placeUnsysCanvasPromptTurn(input: {
  scene: UnsysCanvasScene | null | undefined;
  question?: string | null;
  answer: string;
  selectedElements?: readonly UnsysCanvasElement[] | null;
  keepQuestion?: boolean;
  viewportCenter?: { x: number; y: number } | null;
  turnId?: string | null;
}): {
  scene: UnsysCanvasScene;
  questionHost: UnsysCanvasElement | null;
  answerHost: UnsysCanvasElement | null;
  slots: { question: UnsysCanvasPromptSlot | null; answer: UnsysCanvasPromptSlot | null };
} {
  const turnId = String(input.turnId || `prompt-${Date.now()}`);
  let scene = serializeUnsysCanvasScene(input.scene);
  const selected = liveSelected(scene, input.selectedElements);
  let questionHost: UnsysCanvasElement | null = null;
  let questionSlot: UnsysCanvasPromptSlot | null = null;
  if (input.keepQuestion) {
    const placed = placeUnsysCanvasPromptQuestion({
      scene,
      text: String(input.question || "").trim(),
      selectedElements: selected,
      viewportCenter: input.viewportCenter,
      turnId,
    });
    scene = placed.scene;
    questionHost = placed.host;
    questionSlot = placed.host ? placed.slot : null;
  }
  const bindFrom = questionHost ? [questionHost] : selected;
  const answer = placeUnsysCanvasPromptAnswer({
    scene,
    text: input.answer,
    selectedElements: selected,
    bindFrom,
    viewportCenter: input.viewportCenter,
    turnId,
  });
  return {
    scene: answer.scene,
    questionHost,
    answerHost: answer.host,
    slots: { question: questionSlot, answer: answer.host ? answer.slot : null },
  };
}
