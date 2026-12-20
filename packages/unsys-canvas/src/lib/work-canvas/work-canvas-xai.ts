/**
 * Work canvas xAI: ask/command run (parse lives in xai-parse).
 */
import { stripLearnerFacingWrappers } from "@/lib/session-format-wrapper";
import {
  type PromptWorkspaceContext,
  type PromptWorkspaceContextInput,
} from "@/lib/prompt-session-context";
import {
  formatUnsysCanvasUnparseableReply,
} from "@/lib/work-canvas/command-errors";
import {
  expandUnsysCanvasCommandSelection,
  fanUnsysCanvasLabeledNodes,
  placeUnsysCanvasPrettyReply,
  replaceUnsysCanvasSelection,
  type UnsysCanvasAskKind,
} from "@/lib/work-canvas/work-canvas-commands";
import { placeUnsysCanvasConnectReply } from "@/lib/work-canvas/work-canvas-connect";
import { parseUnsysCanvasPrettyEdits } from "@/lib/work-canvas/work-canvas-pretty";
import {
  buildUnsysCanvasClearOverlapsUserMessage,
  unsysCanvasSelectionSummary,
  unsysCanvasWithDomainPrefix,
  unsysCanvasXaiToolsInstruction,
} from "@/lib/work-canvas/work-canvas-prompts";
import {
  UNSYS_CANVAS_OVERLAP_GAP,
  unsysCanvasNormalizedRect,
} from "@/lib/work-canvas/work-canvas-geometry";
import {
  BOARD_INSTRUCTION_NOTE_KEY,
  unsysCanvasNoteLabel,
  UNSYS_CANVAS_COMPRESS_WORK_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_TEXT_BOX_WIDTH,
  TEXT_ORIGIN_X,
  TEXT_ORIGIN_Y,
  asRecord,
  convertToExcalidrawElements,
  unsysCanvasContentBounds,
  unsysCanvasHasLiveElements,
  unsysCanvasSelectedLive,
  nextElementId,
  normalizeExtraSkeletons,
  serializeUnsysCanvasScene,
  withUnsysCanvasGridAppState,
  wrapUnsysCanvasText,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
  type UnsysCanvasSkeleton,
} from "@/lib/work-canvas/work-canvas-scene";
import { withUnsysCanvasAutoLayout } from "@/lib/work-canvas/work-canvas-chrome";
import {
  unsysCanvasEmptyNearbyOrigin,
  unsysCanvasXaiNoteElements,
  mergeUnsysCanvasTurnOntoLiveWorkCanvas,
  placeTurn,
  settleUnsysCanvasIncoming,
} from "@/lib/work-canvas/work-canvas-place";
import {
  crystallizeUnsysCanvasCluster,
  placeUnsysCanvasGhostFork,
  placeUnsysCanvasGhostTurn,
  UNSYS_CANVAS_GHOST_POKE_STROKE,
} from "@/lib/work-canvas/work-canvas-ghosts";
import { isUnsysCanvasGhostCommand } from "@/lib/work-canvas/work-canvas-lenses";
import {
  extractJsonObject,
  unsysCanvasCommandProse,
  parseUnsysCanvasCanvasTurn,
} from "@/lib/work-canvas/work-canvas-xai-parse";

export const UNSYS_CANVAS_COMPRESS_WORK_LABEL = "Compress work";
export const UNSYS_CANVAS_COMPRESS_WORK_LOADING_LABEL = "Compressing work";

export function unsysCanvasLiveElements(
  scene: UnsysCanvasScene | null | undefined,
): UnsysCanvasElement[] {
  return serializeUnsysCanvasScene(scene).elements.filter((el) => !el.isDeleted);
}

export function unsysCanvasCanCompress(
  scene: UnsysCanvasScene | null | undefined,
): boolean {
  return unsysCanvasHasLiveElements(scene);
}

/** LLM user message: compress the whole board into one knowledge summary. */
export function buildUnsysCanvasCompressUserMessage(input: {
  scene?: UnsysCanvasScene | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = unsysCanvasLiveElements(input.scene);
  const body = [
    "Compress the current Work canvas the way an expert compresses knowledge: one dense summary that preserves the essential structure, claims, and relations.",
    "The board will be replaced with that single summary. Do not add new topics.",
    "",
    "Board contents:",
    unsysCanvasSelectionSummary(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

/**
 * Replace the board with one text element — the compressed summary.
 * Empty summary leaves the current scene unchanged.
 */
export function compressUnsysCanvasScene(
  scene: UnsysCanvasScene | null | undefined,
  summary: unknown,
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const text = String(summary ?? "").trim();
  if (!text) return current;
  const converted = unsysCanvasXaiNoteElements({
    text,
    x: TEXT_ORIGIN_X,
    y: TEXT_ORIGIN_Y,
    label: unsysCanvasNoteLabel("selective-compress"),
    customData: {
      [UNSYS_CANVAS_COMPRESS_WORK_CUSTOM_DATA_KEY]: true,
      author: "xai",
    },
  }).elements;
  if (!converted.length) return current;
  return {
    elements: converted,
    appState: withUnsysCanvasGridAppState({
      ...asRecord(current.appState),
      selectedElementIds: {},
    }),
    files: {},
  };
}

export function applyUnsysCanvasReplyToWorkCanvas(
  scene: UnsysCanvasScene | null | undefined,
  rawReply: string | null | undefined,
  extras?: UnsysCanvasSkeleton[] | null,
): UnsysCanvasScene {
  const parsed = parseUnsysCanvasCanvasTurn(rawReply);
  const extra = [...(parsed.elements ?? []), ...normalizeExtraSkeletons(extras)];
  return placeTurn(scene, { ...parsed, elements: extra });
}

/** Instruct XAI to suggest a scene origin alongside the restorable board. */
export const UNSYS_CANVAS_TURN_ORIGIN_INSTRUCTION =
  'Suggest a scene origin for that reply as JSON "origin": {"x": number, "y": number} tucked against the existing cluster, usually directly under nearby marks. Do not jump far to the right. Origin is JSON only — never mention origin, placement, Check/ask, or that a question sits in the right place in "text".';

const UNSYS_CANVAS_CONTEXT_TEXT_MAX = 220;
const UNSYS_CANVAS_CONTEXT_MAX_MARKS = 24;

export function unsysCanvasXaiNeedsBoardContext(kind?: string | null): boolean {
  return !kind || kind === "ask" || kind === "draw";
}

export function unsysCanvasXaiMaxTokens(kind?: string | null): number {
  if (kind === "concepts") return 220;
  if (kind === "connect") return 180;
  if (kind === "simplify") return 280;
  if (kind === "pretty") return 900;
  if (kind === "refactor" || kind === "check" || kind === "suggest-insight") return 400;
  if (kind === "selective-compress" || kind === "clear-overlaps" || kind === "declutter") return 360;
  if (kind === "math-translate") return 120;
  return 800;
}

/** Per-request AbortSignal budget. Commands skip the board listing and should return sooner. */
export function unsysCanvasXaiFetchTimeout(kind?: string | null): number {
  return unsysCanvasXaiNeedsBoardContext(kind) ? 60_000 : 45_000;
}

function formatCanvasMeasure(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 1000) / 1000;
  if (Object.is(rounded, -0)) return "0";
  return String(rounded);
}

function unsysCanvasContextSkipChrome(el: UnsysCanvasElement): boolean {
  const part = el.customData?.[BOARD_INSTRUCTION_NOTE_KEY];
  return part === "header" || part === "label" || part === "body";
}

/**
 * Compact board listing: type plus truncated text. Positions are omitted so
 * the model does not spend tokens reconstructing the full scene.
 */
export function unsysCanvasCompactListing(
  scene: UnsysCanvasScene | { elements?: unknown } | null | undefined,
  options?: { maxMarks?: number },
): string {
  const live = serializeUnsysCanvasScene(scene).elements.filter(
    (el) => !el.isDeleted && el.type !== "cursor" && !unsysCanvasContextSkipChrome(el),
  );
  if (!live.length) return "(no live elements)";
  const cap = Math.max(1, options?.maxMarks ?? UNSYS_CANVAS_CONTEXT_MAX_MARKS);
  const shown = live.slice(0, cap);
  const lines = shown.map((el) => {
    const text = String(el.originalText || el.text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, UNSYS_CANVAS_CONTEXT_TEXT_MAX);
    return text ? `[${el.type}] ${JSON.stringify(text)}` : `[${el.type}]`;
  });
  if (live.length > cap) lines.push(`…and ${live.length - cap} more marks`);
  return lines.join("\n");
}

/**
 * Every non-deleted mark: type, position, size, and text.
 * Deleted elements and collaborator cursors are omitted.
 */
export function unsysCanvasLiveGeometryListing(
  scene: UnsysCanvasScene | { elements?: unknown } | null | undefined,
): string {
  const live = serializeUnsysCanvasScene(scene).elements.filter(
    (el) => !el.isDeleted && el.type !== "cursor",
  );
  if (!live.length) return "(no live elements)";
  return live
    .map((el) => {
      const head = `${el.type} x=${formatCanvasMeasure(el.x)} y=${formatCanvasMeasure(el.y)} width=${formatCanvasMeasure(el.width)} height=${formatCanvasMeasure(el.height)}`;
      const text = String(el.originalText || el.text || "").replace(/\s+/g, " ").trim();
      return text ? `${head} text=${JSON.stringify(text)}` : head;
    })
    .join("\n");
}

/** User-message payload: compact live-board contents and drawing tools. */
export function unsysCanvasTurnContextMessage(
  scene: UnsysCanvasScene | null | undefined,
  input?: {
    boardLabel?: string;
    workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
    kind?: UnsysCanvasAskKind | string | null;
  },
): string {
  const board = String(input?.boardLabel || "CHAPTER").trim() || "CHAPTER";
  const listing = unsysCanvasCompactListing(scene);
  const body = `CURRENT ${board} WORK CANVAS (compact: type and text of live marks; positions omitted). Co-author this board: your reply is placed as a Work note the learner can move and edit. ${unsysCanvasXaiToolsInstruction()}\n${listing}`;
  return unsysCanvasWithDomainPrefix(body, input?.workspace);
}

export const UNSYS_CANVAS_QUICK_ACTION_CHECK = "check" as const;

export type UnsysCanvasQuickActionId = typeof UNSYS_CANVAS_QUICK_ACTION_CHECK;

/** Canned Check intent. It goes through the ask path. */
export function unsysCanvasQuickActionPrompt(
  _action: typeof UNSYS_CANVAS_QUICK_ACTION_CHECK,
): string {
  return "Check this selection. Say what holds and what to fix. Answer directly. Do not mention Check/ask, commands, or placement. Stay on the workspace/block domain, and do not invent unrelated topics.";
}

const UNSYS_CONCEPT_LABEL_MAX = 8;
const UNSYS_CONCEPT_LABEL_MAX_CHARS = 72;

function unsysCanvasCleanConceptLabel(raw: string): string {
  return String(raw || "")
    .replace(/^\s*(?:[-*•]+|\d+[.)])\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function unsysCanvasTakeConceptLabels(items: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const label = unsysCanvasCleanConceptLabel(item);
    if (label.length < 2 || label.length > UNSYS_CONCEPT_LABEL_MAX_CHARS) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= UNSYS_CONCEPT_LABEL_MAX) break;
  }
  return out;
}

/** Concept names from an XAI Concepts reply: JSON list, labeled shapes, or one name per line. */
export function unsysCanvasConceptLabels(
  raw: string | null | undefined,
  payload?: {
    text?: string | null;
    elements?: UnsysCanvasSkeleton[] | null;
  },
): string[] {
  const source = String(raw || "").trim();
  const parsed = extractJsonObject(source);
  const fromJson = parsed?.concepts ?? parsed?.labels;
  if (Array.isArray(fromJson)) {
    const labels = unsysCanvasTakeConceptLabels(fromJson.map((item) => String(item ?? "")));
    if (labels.length) return labels;
  }
  const fromElements = unsysCanvasTakeConceptLabels(
    (payload?.elements ?? []).map((el) => String(el?.label?.text || el?.text || "")),
  );
  if (fromElements.length) return fromElements;
  const prose = stripLearnerFacingWrappers(String(payload?.text || parsed?.text || source).trim());
  const lines = prose
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const fromLines = unsysCanvasTakeConceptLabels(lines);
  if (fromLines.length >= 2) return fromLines;
  if (fromLines.length === 1 && lines.length === 1) {
    const parts = fromLines[0]!.split(/\s*(?:,|;|•)\s+|\s+and\s+/i);
    const fromParts = unsysCanvasTakeConceptLabels(parts);
    if (fromParts.length >= 2) return fromParts;
  }
  return fromLines;
}

export function joinUnsysCanvasSelection(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): { scene: UnsysCanvasScene; joined: boolean; parts: UnsysCanvasElement[] } {
  const current = serializeUnsysCanvasScene(scene);
  const live = unsysCanvasSelectedLive(current, selectedElements);
  if (live.length < 2) return { scene: current, joined: false, parts: [] };
  const textual = live.filter((el) => String(el.originalText || el.text || "").trim());
  if (textual.length >= 2) {
    const ordered = [...textual].sort((a, b) => {
      const dy = (Number(a.y) || 0) - (Number(b.y) || 0);
      if (Math.abs(dy) > 8) return dy;
      return (Number(a.x) || 0) - (Number(b.x) || 0);
    });
    const text = ordered
      .map((el) => String(el.originalText || el.text || "").trim())
      .filter(Boolean)
      .join("\n\n");
    const bounds = unsysCanvasContentBounds(ordered);
    const created = convertToExcalidrawElements([
      {
        type: "text",
        text,
        x: bounds?.minX ?? (Number(ordered[0]?.x) || 0),
        y: bounds?.minY ?? (Number(ordered[0]?.y) || 0),
        width: UNSYS_CANVAS_TEXT_BOX_WIDTH,
        autoResize: false,
        customData: { ileJoin: true },
      },
    ]);
    if (!created.length || !text) return { scene: current, joined: false, parts: [] };
    const remove = new Set(ordered.map((el) => el.id));
    return {
      scene: {
        ...current,
        elements: [...current.elements.filter((el) => !remove.has(el.id)), ...created],
      },
      joined: true,
      parts: created,
    };
  }
  const groupId = nextElementId("join");
  const ids = new Set(live.map((el) => el.id));
  const parts: UnsysCanvasElement[] = [];
  const elements = current.elements.map((el) => {
    if (!ids.has(el.id) || el.isDeleted) return el;
    const groupIds = Array.isArray(el.groupIds) ? el.groupIds.filter((id) => id !== groupId) : [];
    const next = { ...el, groupIds: [...groupIds, groupId] };
    parts.push(next);
    return next;
  });
  if (parts.length < 2) return { scene: current, joined: false, parts: [] };
  return { scene: { ...current, elements }, joined: true, parts };
}

export type UnsysCanvasClearOverlapsResult = {
  scene: UnsysCanvasScene;
  separated: boolean;
  needsModel: boolean;
  moved: boolean;
};

export function compressUnsysCanvasSelection(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
  summary: unknown,
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const text = unsysCanvasCommandProse(String(summary ?? ""));
  const liveSelected = unsysCanvasSelectedLive(current, selectedElements);
  if (!text || !liveSelected.length) return current;
  const bounds = unsysCanvasContentBounds(liveSelected);
  const created = unsysCanvasXaiNoteElements({
    text,
    x: bounds?.minX ?? TEXT_ORIGIN_X,
    y: bounds?.minY ?? TEXT_ORIGIN_Y,
    label: unsysCanvasNoteLabel("selective-compress"),
    customData: {
      [UNSYS_CANVAS_COMPRESS_WORK_CUSTOM_DATA_KEY]: true,
      ileSelectiveCompression: true,
      author: "xai",
    },
  }).elements;
  if (!created.length) return current;
  const remove = new Set(liveSelected.map((el) => el.id));
  const kept = current.elements.filter((el) => !remove.has(el.id));
  const settled = settleUnsysCanvasIncoming(
    created,
    kept.filter((el) => !el.isDeleted),
  );
  return {
    ...current,
    elements: [...kept, ...settled],
    appState: {
      ...current.appState,
      selectedElementIds: {},
    },
  };
}

type UnsysCanvasLayoutEdit = {
  id: string;
  text: string | null;
  x: number | null;
  y: number | null;
};

function parseUnsysCanvasLayoutEdits(raw: unknown): UnsysCanvasLayoutEdit[] {
  let record: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    record = extractJsonObject(raw);
  } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    record = raw as Record<string, unknown>;
  }
  const list = record && Array.isArray(record.elements)
    ? record.elements
    : Array.isArray(raw)
      ? raw
      : [];
  const edits: UnsysCanvasLayoutEdit[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    const text = typeof rec.text === "string" ? rec.text.trim() : "";
    const x = Number(rec.x);
    const y = Number(rec.y);
    edits.push({
      id,
      text: text || null,
      x: Number.isFinite(x) ? x : null,
      y: Number.isFinite(y) ? y : null,
    });
  }
  return edits;
}

function unsysCanvasEditForElement(
  edits: readonly UnsysCanvasLayoutEdit[],
  el: UnsysCanvasElement,
  indexAmongSelected: number,
  matchById: boolean,
): UnsysCanvasLayoutEdit | null {
  if (matchById) return edits.find((edit) => edit.id === el.id) ?? null;
  return edits[indexAmongSelected] ?? null;
}

/**
 * Reply the refactor and clear-overlaps applies should read.
 * Prefer layout JSON in the original assistant string. When that string has no
 * edits, use typed canvas elements (a tools-shaped reply).
 */
export function unsysCanvasLayoutReply(
  raw: string | null | undefined,
  elements?: readonly UnsysCanvasSkeleton[] | null,
): unknown {
  const source = String(raw || "");
  if (parseUnsysCanvasLayoutEdits(source).length) return source;
  const list = (elements ?? []).filter((el) => el && typeof el === "object");
  if (list.length) return { elements: list };
  return source;
}

/** Rephrase and move the selection. Unselected marks keep their text and positions. */
export function applyUnsysCanvasRefactor(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
  reply: unknown,
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const liveSelected = unsysCanvasSelectedLive(current, selectedElements);
  if (!liveSelected.length) return current;
  const edits = parseUnsysCanvasLayoutEdits(reply);
  if (!edits.length) return current;
  const selectedIds = new Set(liveSelected.map((el) => el.id));
  const matchById = edits.some((edit) => edit.id && selectedIds.has(edit.id));
  let ordinal = 0;
  return {
    ...current,
    elements: current.elements.map((el) => {
      if (!selectedIds.has(el.id) || el.isDeleted) return el;
      const edit = unsysCanvasEditForElement(edits, el, ordinal, matchById);
      ordinal += 1;
      if (!edit) return el;
      const next: UnsysCanvasElement = { ...el, version: (Number(el.version) || 1) + 1 };
      if (edit.text) {
        if (el.type === "text") {
          const wrapped = wrapUnsysCanvasText(
            edit.text,
            Number(el.width) || UNSYS_CANVAS_TEXT_BOX_WIDTH,
          );
          next.text = wrapped.text;
          next.originalText = edit.text;
          next.height = wrapped.height;
        } else {
          next.text = edit.text;
          next.originalText = edit.text;
        }
      }
      if (edit.x != null) next.x = edit.x;
      if (edit.y != null) next.y = edit.y;
      return next;
    }),
  };
}

/** Append one suggested-insight mark. The selection stays put and is not saved. */
export function applyUnsysCanvasSuggestInsight(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
  suggestion: unknown,
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const text = unsysCanvasCommandProse(String(suggestion ?? ""));
  const liveSelected = unsysCanvasSelectedLive(current, selectedElements);
  if (!text || !liveSelected.length) return current;
  const origin = unsysCanvasEmptyNearbyOrigin({
    elements: current.elements,
    near: liveSelected,
    box: { width: UNSYS_CANVAS_TEXT_BOX_WIDTH, height: 80 },
  });
  const created = unsysCanvasXaiNoteElements({
    text,
    x: origin.x,
    y: origin.y,
    label: unsysCanvasNoteLabel("suggest-insight"),
    customData: {
      author: "xai",
      ileSuggestedInsight: true,
    },
  }).elements;
  if (!created.length) return current;
  const settled = settleUnsysCanvasIncoming(
    created,
    current.elements.filter((el) => !el.isDeleted),
  );
  return {
    ...current,
    elements: [...current.elements, ...settled],
  };
}

export function unsysCanvasSceneVisiblyChanged(
  before: UnsysCanvasScene | null | undefined,
  after: UnsysCanvasScene | null | undefined,
): boolean {
  const previous = serializeUnsysCanvasScene(before).elements.filter((el) => !el.isDeleted);
  const next = serializeUnsysCanvasScene(after).elements.filter((el) => !el.isDeleted);
  if (previous.length !== next.length) return true;
  const byId = new Map(previous.map((el) => [el.id, el]));
  for (const el of next) {
    const prior = byId.get(el.id);
    if (!prior) return true;
    if (
      prior.x !== el.x ||
      prior.y !== el.y ||
      prior.width !== el.width ||
      prior.height !== el.height ||
      String(prior.text || "") !== String(el.text || "") ||
      String(prior.originalText || "") !== String(el.originalText || "")
    ) {
      return true;
    }
  }
  return false;
}

/** @deprecated Use formatUnsysCanvasCommandError / formatUnsysCanvasUnparseableReply. */
export function unsysCanvasAskFallback(kind?: UnsysCanvasAskKind | null): string {
  return formatUnsysCanvasUnparseableReply(kind);
}

export {
  formatUnsysCanvasCommandError,
  formatUnsysCanvasUnparseableReply,
  unsysCanvasCommandDisplayName,
} from "@/lib/work-canvas/command-errors";

export function applyUnsysCanvasCommandErrorNotice(input: {
  live: UnsysCanvasScene | null | undefined;
  message: string;
  fallbackOrigin?: { x?: number; y?: number } | null;
  reserved?: readonly { x: number; y: number }[] | null;
}): UnsysCanvasScene {
  const text = String(input.message || "").trim();
  if (!text) return serializeUnsysCanvasScene(input.live);
  return withUnsysCanvasAutoLayout(
    mergeUnsysCanvasTurnOntoLiveWorkCanvas(
      input.live,
      { text },
      { fallbackOrigin: input.fallbackOrigin, reserved: input.reserved },
    ),
  );
}

/**
 * Apply an XAI command reply. Layout commands that cannot edit still place the
 * coaching/fallback sentence so the click is never a silent no-op.
 */
export function applyUnsysCanvasAskReply(input: {
  kind?: UnsysCanvasAskKind | null;
  live: UnsysCanvasScene | null | undefined;
  selectedElements: readonly UnsysCanvasElement[] | null | undefined;
  payload: {
    text?: string | null;
    raw?: string | null;
    elements?: UnsysCanvasSkeleton[] | null;
    origin?: { x?: number; y?: number } | null;
    turnId?: string | null;
  };
  fallbackOrigin?: { x?: number; y?: number } | null;
  reserved?: readonly { x: number; y: number }[] | null;
}): UnsysCanvasScene {
  const live = serializeUnsysCanvasScene(input.live);
  const selected = expandUnsysCanvasCommandSelection(live, input.selectedElements);
  const kind = input.kind ?? null;
  const noteLabel = unsysCanvasNoteLabel(kind);
  const source =
    kind && kind !== "ask" ? String(input.payload.raw || "") : String(input.payload.text || "");
  const layoutReply = unsysCanvasLayoutReply(input.payload.raw, input.payload.elements);
  const merge = (text: string, extra?: UnsysCanvasSkeleton[] | null) =>
    mergeUnsysCanvasTurnOntoLiveWorkCanvas(
      live,
      {
        text,
        elements: extra ?? input.payload.elements,
        turnId: input.payload.turnId,
        origin: input.payload.origin,
        label: noteLabel,
      },
      {
        fallbackOrigin: input.fallbackOrigin,
        reserved: input.reserved,
      },
    );
  let next = live;
  if (kind === "selective-compress") {
    next = compressUnsysCanvasSelection(live, selected, source);
  } else if (kind === "refactor") {
    next = replaceUnsysCanvasSelection(live, selected, {
      text: input.payload.text,
      elements: input.payload.elements,
      turnId: input.payload.turnId,
      label: noteLabel,
    });
  } else if (kind === "simplify") {
    const text = stripLearnerFacingWrappers(String(input.payload.text || "").trim());
    if (text) {
      next = fanUnsysCanvasLabeledNodes(live, selected, [text], "ileSimplify").scene;
    }
  } else if (kind === "pretty") {
    // Pretty tidies the marks that are there. The reply may only correct
    // wording; it never adds content, so its prose and shapes are ignored.
    const placed = placeUnsysCanvasPrettyReply(live, selected, {
      edits: parseUnsysCanvasPrettyEdits(input.payload.raw),
    });
    if (placed.placed) next = placed.scene;
  } else if (kind === "connect") {
    const text = stripLearnerFacingWrappers(String(input.payload.text || "").trim());
    if (text) {
      next = placeUnsysCanvasConnectReply(live, selected, {
        text,
        turnId: input.payload.turnId,
      });
    }
  } else if (kind === "concepts") {
    const labels = unsysCanvasConceptLabels(source, {
      text: input.payload.text,
      elements: input.payload.elements,
    });
    next = fanUnsysCanvasLabeledNodes(live, selected, labels, "ileConcepts").scene;
  } else if (kind === "suggest-insight") {
    next = applyUnsysCanvasSuggestInsight(live, selected, source);
  } else if (kind === "declutter" || kind === "clear-overlaps") {
    next = applyUnsysCanvasPositionEdits(live, selected, layoutReply);
  } else if (kind === "crystallize") {
    next = crystallizeUnsysCanvasCluster(
      live,
      selected,
      stripLearnerFacingWrappers(String(input.payload.text || "").trim()),
    ).scene;
  } else if (kind === "fork-ghosts") {
    next = placeUnsysCanvasGhostFork(
      live,
      selected,
      stripLearnerFacingWrappers(String(input.payload.text || ""))
        .split(/\n{2,}/)
        .map((part) => part.trim()),
    ).scene;
  } else if (isUnsysCanvasGhostCommand(kind)) {
    next = placeUnsysCanvasGhostTurn({
      scene: live,
      selected,
      text: stripLearnerFacingWrappers(String(input.payload.text || "").trim()),
      kind: String(kind),
      stroke: kind === "poke" ? UNSYS_CANVAS_GHOST_POKE_STROKE : undefined,
      maxNotes: kind === "poke" ? 2 : 3,
    }).scene;
  } else {
    next = merge(stripLearnerFacingWrappers(String(input.payload.text || "").trim()));
  }
  if (unsysCanvasSceneVisiblyChanged(live, next)) return withUnsysCanvasAutoLayout(next);
  const recoverable =
    kind === "pretty" ? "" : stripLearnerFacingWrappers(String(input.payload.text || "").trim());
  if (kind !== "pretty" && (recoverable || normalizeExtraSkeletons(input.payload.elements).length)) {
    const recovered = merge(recoverable);
    if (unsysCanvasSceneVisiblyChanged(live, recovered)) return withUnsysCanvasAutoLayout(recovered);
  }
  // Nothing usable was placed. Show a plain error notice, not a command-styled result.
  return applyUnsysCanvasCommandErrorNotice({
    live,
    message: formatUnsysCanvasUnparseableReply(kind),
    fallbackOrigin: input.fallbackOrigin,
    reserved: input.reserved,
  });
}

/** Move selected marks to new positions. Text and type stay. */
export function applyUnsysCanvasPositionEdits(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
  reply: unknown,
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const liveSelected = unsysCanvasSelectedLive(current, selectedElements);
  if (!liveSelected.length) return current;
  const edits = parseUnsysCanvasLayoutEdits(reply);
  if (!edits.length) return current;
  const selectedIds = new Set(liveSelected.map((el) => el.id));
  const matchById = edits.some((edit) => edit.id && selectedIds.has(edit.id));
  let ordinal = 0;
  return {
    ...current,
    elements: current.elements.map((el) => {
      if (!selectedIds.has(el.id) || el.isDeleted) return el;
      const edit = unsysCanvasEditForElement(edits, el, ordinal, matchById);
      ordinal += 1;
      if (!edit || (edit.x == null && edit.y == null)) return el;
      return {
        ...el,
        x: edit.x == null ? el.x : edit.x,
        y: edit.y == null ? el.y : edit.y,
        version: (Number(el.version) || 1) + 1,
      };
    }),
  };
}

function unsysCanvasRectSeparation(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
): number {
  const sepX = a.maxX <= b.minX ? b.minX - a.maxX : b.maxX <= a.minX ? a.minX - b.maxX : 0;
  const sepY = a.maxY <= b.minY ? b.minY - a.maxY : b.maxY <= a.minY ? a.minY - b.maxY : 0;
  if (sepX > 0 || sepY > 0) return Math.max(sepX, sepY);
  return 0;
}

function unsysCanvasBoxesTouch(
  rects: readonly { minX: number; minY: number; maxX: number; maxY: number }[],
): boolean {
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      if (unsysCanvasRectSeparation(rects[i]!, rects[j]!) <= 0) return true;
    }
  }
  return false;
}

/**
 * Separate a selection with a local column layout.
 * Already-gapped selections stay put. XAI is requested only when a box cannot be measured.
 */
export function clearUnsysCanvasSelectionOverlaps(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasClearOverlapsResult {
  const current = serializeUnsysCanvasScene(scene);
  const liveSelected = unsysCanvasSelectedLive(current, selectedElements);
  if (liveSelected.length < 2) {
    return { scene: current, separated: true, needsModel: false, moved: false };
  }
  const measured = liveSelected.map((el) => ({
    el,
    rect: unsysCanvasNormalizedRect(el),
  }));
  if (measured.some((item) => !item.rect)) {
    return { scene: current, separated: false, needsModel: true, moved: false };
  }
  const rects = measured.map((item) => item.rect!);
  if (!unsysCanvasBoxesTouch(rects)) {
    return { scene: current, separated: true, needsModel: false, moved: false };
  }
  const ordered = measured
    .map((item) => ({ el: item.el, rect: item.rect! }))
    .sort((a, b) => a.rect.minY - b.rect.minY || a.rect.minX - b.rect.minX);
  const anchorX = Math.min(...rects.map((rect) => rect.minX));
  let cursorY = Math.min(...rects.map((rect) => rect.minY));
  const placed = new Map<string, UnsysCanvasElement>();
  for (const item of ordered) {
    const dx = anchorX - item.rect.minX;
    const dy = cursorY - item.rect.minY;
    placed.set(item.el.id, {
      ...item.el,
      x: item.el.x + dx,
      y: item.el.y + dy,
      version: (Number(item.el.version) || 1) + 1,
    });
    cursorY += item.rect.maxY - item.rect.minY + UNSYS_CANVAS_OVERLAP_GAP;
  }
  const nextElements = current.elements.map((el) => placed.get(el.id) ?? el);
  const placedRects = [...placed.values()]
    .map((el) => unsysCanvasNormalizedRect(el))
    .filter((rect): rect is NonNullable<typeof rect> => Boolean(rect));
  if (placedRects.length !== placed.size || unsysCanvasBoxesTouch(placedRects)) {
    return { scene: current, separated: false, needsModel: true, moved: false };
  }
  const moved = liveSelected.some((el) => {
    const next = placed.get(el.id);
    return !next || next.x !== el.x || next.y !== el.y;
  });
  return {
    scene: { ...current, elements: nextElements },
    separated: true,
    needsModel: false,
    moved,
  };
}

/** Call `ask` only when a local layout cannot separate the selection. */
export function runUnsysCanvasClearOverlaps(input: {
  scene: UnsysCanvasScene | null | undefined;
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
  ask?: ((message: string) => void) | null;
}): UnsysCanvasClearOverlapsResult {
  const result = clearUnsysCanvasSelectionOverlaps(input.scene, input.selectedElements);
  if (result.needsModel && input.ask) {
    input.ask(
      buildUnsysCanvasClearOverlapsUserMessage({
        selectedElements: input.selectedElements,
        workspace: input.workspace,
      }),
    );
  }
  return result;
}

export function unsysCanvasAddedElementIds(
  before: { elements?: readonly { id?: string | null; isDeleted?: boolean }[] | null } | null | undefined,
  after: { elements?: readonly { id?: string | null; isDeleted?: boolean }[] | null } | null | undefined,
): string[] {
  const seen = new Set<string>();
  for (const el of before?.elements ?? []) {
    const id = String(el?.id || "").trim();
    if (id) seen.add(id);
  }
  const ids: string[] = [];
  for (const el of after?.elements ?? []) {
    const id = String(el?.id || "").trim();
    if (!id || el?.isDeleted || seen.has(id)) continue;
    ids.push(id);
  }
  return ids;
}
