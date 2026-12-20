/**
 * Work-canvas command catalog, slash drafts, and local command apply.
 * Prompt text for those commands lives with the other prompts.
 */
import { stripLearnerFacingWrappers } from "@/lib/session-format-wrapper";
import {
  UNSYS_CANVAS_OVERLAP_GAP,
  unsysCanvasNormalizedRect,
} from "@/lib/work-canvas/work-canvas-geometry";
import {
  BOARD_INSTRUCTION_NOTE_KEY,
  unsysCanvasNoteLabel,
  UNSYS_CANVAS_END_ARROWHEAD,
  UNSYS_CANVAS_TEXT_BOX_WIDTH,
  TEXT_ORIGIN_X,
  TEXT_ORIGIN_Y,
  convertToExcalidrawElements,
  unsysCanvasContentBounds,
  unsysCanvasSelectedLive,
  normalizeExtraSkeletons,
  serializeUnsysCanvasScene,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
  type UnsysCanvasSkeleton,
} from "@/lib/work-canvas/work-canvas-scene";
import { withUnsysCanvasAutoLayout } from "@/lib/work-canvas/work-canvas-chrome";
import {
  placeUnsysCanvasLabeledNotes,
  unsysCanvasEmptyNearbyOriginWithReserved,
  unsysCanvasEstimateNoteSize,
  unsysCanvasPlaceCardStack,
  unsysCanvasXaiNoteElements,
  placeTurn,
  settleUnsysCanvasIncoming,
} from "@/lib/work-canvas/work-canvas-place";

export const UNSYS_CANVAS_SELECTIVE_COMPRESSION_LABEL = "Compress";
export { UNSYS_CANVAS_OVERLAP_GAP };

export const UNSYS_CANVAS_COMMANDS = [
  {
    id: "simplify",
    label: "Simplify",
    tooltip:
      "Keep the original marks and place a shorter, plainer rewrite next to them. If the selection is a term, make the meaning plain.",
    shortcut: "s",
    gesture: null,
    gestureHint: null,
    needsSelection: true,
    boardOnly: false,
    replacesSelection: false,
  },
  {
    id: "breakdown",
    label: "Subdivide",
    tooltip: "Keep the original mark and fan its parts into smaller nodes, linked with arrows.",
    shortcut: "b",
    gesture: null,
    gestureHint: null,
    needsSelection: true,
    boardOnly: false,
    replacesSelection: false,
  },
  {
    id: "concepts",
    label: "Concepts",
    tooltip: "Keep the original and fan its named concepts into linked nodes.",
    shortcut: "c",
    gesture: null,
    gestureHint: null,
    needsSelection: true,
    boardOnly: false,
    replacesSelection: false,
  },
  {
    id: "draw",
    label: "Do/run",
    slash: "run",
    tooltip: "Work the highlighted problem: carry it out, compute it, or show the result.",
    shortcut: "d",
    gesture: null,
    gestureHint: null,
    needsSelection: true,
    boardOnly: false,
    replacesSelection: false,
  },
  {
    id: "refactor",
    label: "Refactor",
    tooltip: "Delete the selected marks and replace them with a clearer rewrite.",
    shortcut: "r",
    gesture: null,
    gestureHint: null,
    needsSelection: true,
    boardOnly: false,
    replacesSelection: true,
  },
  {
    id: "questions",
    label: "Questions",
    tooltip:
      "Place three sharp follow-up questions that help you reduce uncertainty about the current thinking or problem.",
    shortcut: "q",
    slash: "questions",
    gesture: null,
    gestureHint: null,
    needsSelection: false,
    boardOnly: false,
    replacesSelection: false,
  },
  {
    id: "marker",
    label: "Marker",
    tooltip:
      "K: paint a soft highlighter overlay to mark words and regions as command context. Does not select or move board marks. Esc stops painting.",
    shortcut: "",
    slash: "marker",
    gesture: null,
    gestureHint: null,
    needsSelection: false,
    boardOnly: false,
    replacesSelection: false,
  },
  {
    id: "clear-marker",
    label: "Clear marker",
    tooltip: "Remove every Marker highlighter stroke from the board.",
    shortcut: "",
    slash: "clearmarker",
    gesture: null,
    gestureHint: null,
    needsSelection: false,
    boardOnly: false,
    replacesSelection: false,
  },
  {
    id: "focus-latest",
    label: "Latest",
    tooltip:
      "Hide every mark except the latest reply the model placed. Toggle off to restore the full board. This is only your view.",
    shortcut: "g",
    slash: "focus",
    gesture: null,
    gestureHint: null,
    needsSelection: false,
    boardOnly: true,
    replacesSelection: false,
  },
] as const;

export type UnsysCanvasCommandId = (typeof UNSYS_CANVAS_COMMANDS)[number]["id"] | (string & {});

export type UnsysCanvasHostCommand = {
  id: string;
  label: string;
  tooltip?: string;
  shortcut?: string;
  slash?: string;
  needsSelection?: boolean;
  /** Ignored. Only Refactor may replace the selection. */
  replacesSelection?: boolean;
  gesture?: string | null;
  gestureHint?: string | null;
  catalog?: boolean;
  needsModel?: boolean;
  placement?: "beside" | "replace";
  run?: (ctx: {
    selectedElements: UnsysCanvasElement[];
    scene: UnsysCanvasScene;
  }) => void | Promise<void>;
};

export type UnsysCanvasAskKind =
  | "ask"
  | "draw"
  | "simplify"
  | "concepts"
  | "check"
  | "selective-compress"
  | "refactor"
  | "questions"
  | "suggest-insight"
  | "clear-overlaps"
  | "declutter";

export const UNSYS_CANVAS_AUTO_LAYOUT_SHORTCUT = "l";
export const UNSYS_CANVAS_AUTO_LAYOUT_LABEL = "Auto layout";
export const UNSYS_CANVAS_AUTO_LAYOUT_TOOLTIP =
  "Toggle: after each command or reply, space loose notes so they do not overlap. Drawings, groups, and linked diagrams stay together.";
export const UNSYS_CANVAS_CHEATSHEET_LABEL = "Command cheat sheet";
export const UNSYS_CANVAS_CONTEXT_MENU_ROW_LABEL = "Right-click menu";
export const UNSYS_CANVAS_CONTEXT_MENU_ROW_HINT = "Right-click";
export const UNSYS_CANVAS_CONTEXT_MENU_ROW_TOOLTIP =
  "Right-click a selection. Every command is listed in the Commands section at the top of the board menu, with its shortcut. Click one to run it on that selection. On touch, press and hold.";

export type UnsysCanvasCommandDef = {
  id: string;
  label: string;
  tooltip: string;
  shortcut: string;
  needsSelection: boolean;
  boardOnly: boolean;
  replacesSelection: boolean;
  slash?: string;
  gesture?: string | null;
  gestureHint?: string | null;
  run?: UnsysCanvasHostCommand["run"];
};

/** Built-in catalog plus host-registered commands. */
export function unsysCanvasCommandsFor(
  _guide?: string | null,
  extras: readonly UnsysCanvasHostCommand[] = [],
): UnsysCanvasCommandDef[] {
  const catalog: UnsysCanvasCommandDef[] = UNSYS_CANVAS_COMMANDS.map((command) => ({ ...command }));
  const seen = new Set(catalog.map((command) => command.id));
  for (const extra of extras) {
    const id = String(extra?.id || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    catalog.push({
      id,
      label: extra.label,
      tooltip: extra.tooltip ?? extra.label,
      shortcut: extra.shortcut ?? "",
      needsSelection: extra.needsSelection ?? false,
      boardOnly: false,
      replacesSelection: false,
      slash: extra.slash,
      gesture: extra.gesture,
      gestureHint: extra.gestureHint,
      run: extra.run,
    });
  }
  return catalog;
}

export const UNSYS_CANVAS_SHORTCUT_MOD_HINT =
  "On a MacBook, hold Option (⌥) and the letter. The same modifier is Alt on other keyboards.";

export function unsysCanvasCommandShortcutKey(shortcut: string | null | undefined): string {
  return String(shortcut || "").trim().toUpperCase();
}

export function unsysCanvasCommandShortcutAppleLabel(shortcut: string | null | undefined): string {
  const key = unsysCanvasCommandShortcutKey(shortcut);
  return key ? `⌥${key}` : "";
}

export function unsysCanvasCommandShortcutAltLabel(shortcut: string | null | undefined): string {
  const key = unsysCanvasCommandShortcutKey(shortcut);
  return key ? `Alt+${key}` : "";
}

export function unsysCanvasCommandShortcutLabel(shortcut: string | null | undefined): string {
  const apple = unsysCanvasCommandShortcutAppleLabel(shortcut);
  const alt = unsysCanvasCommandShortcutAltLabel(shortcut);
  if (!apple) return "";
  return `${apple} / ${alt}`;
}

/** Option/Alt letter from a keydown. Prefer `code` so Mac Option does not send å/ƒ/ß. */
export function unsysCanvasCommandShortcutKeyFromEvent(event: {
  altKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  code?: string;
  key?: string;
}): string | null {
  if (!event.altKey || event.metaKey || event.ctrlKey) return null;
  const fromCode = /^Key([A-Z])$/i.exec(String(event.code || ""));
  if (fromCode) return fromCode[1]!.toLowerCase();
  const key = String(event.key || "").toLowerCase();
  return /^[a-z]$/.test(key) ? key : null;
}

export function unsysCanvasCommandByShortcut(
  key: string | null | undefined,
  guide?: string | null,
  extras: readonly UnsysCanvasHostCommand[] = [],
): UnsysCanvasCommandDef | null {
  const letter = String(key || "")
    .trim()
    .toLowerCase();
  if (!letter) return null;
  return unsysCanvasCommandsFor(guide, extras).find((command) => command.shortcut === letter) ?? null;
}

export function unsysCanvasCommandNeedsSelection(id: string | null | undefined): boolean {
  const command = UNSYS_CANVAS_COMMANDS.find((row) => row.id === id);
  return command ? command.needsSelection : Boolean(String(id || "").trim());
}

/** True when the command drops the original marks before the model reply lands. Only Refactor. */
export function unsysCanvasCommandReplacesSelection(id: string | null | undefined): boolean {
  return String(id || "").trim() === "refactor";
}

function unsysCanvasCommandMatchNames(
  command: UnsysCanvasCommandDef,
): string[] {
  const label = command.label.toLowerCase();
  const names = [
    command.id,
    label,
    label.replace(/[\s/]+/g, ""),
    label.replace(/[\s/]+/g, "-"),
  ];
  if ("slash" in command) {
    const slash = String(command.slash || "")
      .trim()
      .toLowerCase();
    if (slash) names.push(slash);
  }
  return names;
}

export function filterUnsysCanvasCommands(
  query: string | null | undefined,
  guide?: string | null,
  extras: readonly UnsysCanvasHostCommand[] = [],
) {
  const catalog = unsysCanvasCommandsFor(guide, extras);
  const q = String(query || "")
    .trim()
    .toLowerCase();
  if (!q) return catalog;
  return catalog.filter((command) =>
    unsysCanvasCommandMatchNames(command).some((name) => name.startsWith(q)),
  );
}

function unsysCanvasFuzzySubsequence(name: string, query: string): boolean {
  let i = 0;
  for (const ch of name) {
    if (ch === query[i]) i += 1;
    if (i >= query.length) return true;
  }
  return false;
}

export function unsysCanvasCommandFuzzyScore(
  command: UnsysCanvasCommandDef,
  query: string | null | undefined,
): number {
  const q = String(query || "")
    .trim()
    .toLowerCase();
  if (!q) return 1;
  if (command.shortcut && command.shortcut.toLowerCase() === q) return 100;
  let best = 0;
  for (const name of unsysCanvasCommandMatchNames(command)) {
    if (name === q) best = Math.max(best, 90);
    else if (name.startsWith(q)) best = Math.max(best, 80);
    else if (name.includes(q)) best = Math.max(best, 50);
    else if (unsysCanvasFuzzySubsequence(name, q)) best = Math.max(best, 20);
  }
  return best;
}

/** Picker search: prefix, substring, shortcut, then subsequence. */
export function fuzzyFilterUnsysCanvasCommands(
  query: string | null | undefined,
  guide?: string | null,
  extras: readonly UnsysCanvasHostCommand[] = [],
): UnsysCanvasCommandDef[] {
  const catalog = unsysCanvasCommandsFor(guide, extras);
  const q = String(query || "")
    .trim()
    .toLowerCase();
  if (!q) return catalog;
  return catalog
    .map((command) => ({ command, score: unsysCanvasCommandFuzzyScore(command, q) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.command.label.localeCompare(b.command.label))
    .map((row) => row.command);
}

/** Slash draft. `/ask what is force` is Ask plus the typed question. */
export function unsysCanvasCommandDraft(raw: string | null | undefined): {
  slash: boolean;
  query: string;
  rest: string;
  exactId: UnsysCanvasCommandId | null;
} {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed.startsWith("/")) {
    return { slash: false, query: "", rest: trimmed, exactId: null };
  }
  const body = trimmed.slice(1).trim();
  const space = body.search(/\s/);
  const head = (space === -1 ? body : body.slice(0, space)).toLowerCase();
  const rest = space === -1 ? "" : body.slice(space + 1).trim();
  const matches = filterUnsysCanvasCommands(head);
  const exact =
    unsysCanvasCommandsFor().find((command) =>
      unsysCanvasCommandMatchNames(command).includes(head),
    ) ?? (head && matches.length === 1 ? matches[0] : null);
  return { slash: true, query: head, rest, exactId: exact?.id ?? null };
}

function groupUnsysCanvasSplitParts(parts: string[], joiner: string): string[] {
  if (parts.length <= 3) return parts;
  const groups: string[][] = [[], [], []];
  parts.forEach((part, index) => {
    groups[Math.min(2, Math.floor((index * 3) / parts.length))].push(part);
  });
  return groups.map((group) => group.join(joiner)).filter((chunk) => chunk.trim());
}

/** Split source text into 2 or 3 chunks. Empty / single-token text cannot split. */
export function unsysCanvasSplitTextChunks(text: string | null | undefined): string[] {
  const original = String(text || "").replace(/\r\n/g, "\n").trim();
  if (!original) return [];
  const paragraphs = original.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length >= 2) return groupUnsysCanvasSplitParts(paragraphs, "\n\n");
  const lines = original.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length >= 2) return groupUnsysCanvasSplitParts(lines, "\n");
  const sentences = original.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  if (sentences.length >= 2) return groupUnsysCanvasSplitParts(sentences, " ");
  const clauses = original.split(/\s*[,;:|/—–]\s+/).map((part) => part.trim()).filter(Boolean);
  if (clauses.length >= 2) return groupUnsysCanvasSplitParts(clauses, " ");
  const words = original.split(/\s+/).filter(Boolean);
  if (words.length < 2) return [];
  const n = words.length >= 9 ? 3 : 2;
  const groups: string[][] = Array.from({ length: n }, () => []);
  words.forEach((word, index) => {
    groups[Math.min(n - 1, Math.floor((index * n) / words.length))].push(word);
  });
  return groups.map((group) => group.join(" ")).filter(Boolean);
}

function unsysCanvasBoundTextId(
  element: UnsysCanvasElement,
  scene?: UnsysCanvasScene | null,
): string | null {
  const bound = Array.isArray(element.boundElements) ? element.boundElements : [];
  for (const entry of bound) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as { type?: unknown; id?: unknown };
    if (typeof rec.id !== "string" || !rec.id.trim()) continue;
    if (rec.type === "text" || rec.type == null) return rec.id;
  }
  const containerId = element.id;
  const nested = (scene?.elements ?? []).find(
    (el) =>
      unsysCanvasHasSplitText(el) &&
      typeof el.containerId === "string" &&
      el.containerId === containerId,
  );
  return nested?.id ?? null;
}

function unsysCanvasHasSplitText(element: UnsysCanvasElement | null | undefined): boolean {
  return Boolean(
    element &&
      !element.isDeleted &&
      element.type === "text" &&
      String(element.originalText || element.text || "").trim(),
  );
}

/** Selected free text, or bound caption on a selected container. */
export function unsysCanvasSplitTextTarget(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasElement | null {
  const current = serializeUnsysCanvasScene(scene);
  const live = unsysCanvasSelectedLive(current, selectedElements);
  const direct = live.find((el) => unsysCanvasHasSplitText(el));
  if (direct) return current.elements.find((el) => el.id === direct.id) ?? direct;
  for (const el of live) {
    const boundId = unsysCanvasBoundTextId(el, current);
    if (!boundId) continue;
    const bound = current.elements.find((item) => item.id === boundId);
    if (unsysCanvasHasSplitText(bound)) return bound ?? null;
  }
  return null;
}

/** Include bound captions so a labeled rectangle is a real command target. */
export function expandUnsysCanvasCommandSelection(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasElement[] {
  const current = serializeUnsysCanvasScene(scene);
  const live = unsysCanvasSelectedLive(current, selectedElements);
  const byId = new Map(live.map((el) => [el.id, el]));
  for (const el of live) {
    const boundId = unsysCanvasBoundTextId(el, current);
    if (!boundId || byId.has(boundId)) continue;
    const bound = current.elements.find((item) => item.id === boundId && !item.isDeleted);
    if (bound) byId.set(bound.id, bound);
  }
  return [...byId.values()];
}

function unsysCanvasFanHost(
  scene: UnsysCanvasScene,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): { host: UnsysCanvasElement; expanded: UnsysCanvasElement[] } | null {
  const expanded = expandUnsysCanvasCommandSelection(scene, selectedElements);
  const target = unsysCanvasSplitTextTarget(scene, expanded);
  const host =
    (target && typeof target.containerId === "string" && target.containerId
      ? scene.elements.find((el) => el.id === target.containerId && !el.isDeleted)
      : null) ??
    (target ? scene.elements.find((el) => el.id === target.id && !el.isDeleted) ?? target : null) ??
    unsysCanvasSelectedLive(scene, expanded)[0] ??
    null;
  if (!host) return null;
  return { host, expanded };
}

/** Marks the vertical `[` that gathers a Concepts/Breakdown fan-out. */
export const UNSYS_CANVAS_FAN_BRACKET_KEY = "ileFanBracket" as const;

const FAN_BRACKET_INSET = 16;
const FAN_BRACKET_TICK = 8;
const FAN_BIND_GAP = 4;

function unsysCanvasBindFanArrow(
  arrow: UnsysCanvasElement,
  start: UnsysCanvasElement,
  end: UnsysCanvasElement,
  hostBounds: Array<{ id: string; type: "arrow" }>,
) {
  arrow.endArrowhead = UNSYS_CANVAS_END_ARROWHEAD;
  arrow.startArrowhead = null;
  arrow.startBinding = { elementId: start.id, focus: 0, gap: FAN_BIND_GAP };
  arrow.endBinding = { elementId: end.id, focus: 0, gap: FAN_BIND_GAP };
  hostBounds.push({ id: arrow.id, type: "arrow" });
  end.boundElements = [
    ...(Array.isArray(end.boundElements) ? end.boundElements : []),
    { id: arrow.id, type: "arrow" },
  ];
}

type UnsysCanvasFanMark = "ileBreakdown" | "ileConcepts" | "ileSimplify";

function unsysCanvasFanNoteKind(mark: UnsysCanvasFanMark): string {
  if (mark === "ileConcepts") return "concepts";
  if (mark === "ileSimplify") return "simplify";
  return "breakdown";
}

function unsysCanvasFanStem(
  host: UnsysCanvasElement,
  hostRect: { minX: number; minY: number; maxX: number; maxY: number },
  end: UnsysCanvasElement,
  toX: number,
  toY: number,
  mark: UnsysCanvasFanMark,
  hostBounds: Array<{ id: string; type: "arrow" }>,
): UnsysCanvasElement | null {
  const startX = hostRect.maxX;
  const startY = (hostRect.minY + hostRect.maxY) / 2;
  const dx = toX - startX;
  const dy = toY - startY;
  const [arrow] = convertToExcalidrawElements([
    {
      type: "arrow",
      x: startX,
      y: startY,
      width: dx,
      height: dy,
      points: [
        [0, 0],
        [dx, dy],
      ],
      customData: { [mark]: true },
    },
  ]);
  if (!arrow) return null;
  unsysCanvasBindFanArrow(arrow, host, end, hostBounds);
  return arrow;
}

/**
 * One stem from the host into a vertical `[` that brackets the fan-out stack.
 * A single node keeps a direct arrow.
 */
function unsysCanvasFanConnectors(
  host: UnsysCanvasElement,
  hostRect: { minX: number; minY: number; maxX: number; maxY: number },
  settledNodes: UnsysCanvasElement[],
  nodeHosts: UnsysCanvasElement[],
  mark: UnsysCanvasFanMark,
): { connectors: UnsysCanvasElement[]; hostBounds: unknown[] } {
  const hostBounds = Array.isArray(host.boundElements) ? [...host.boundElements] : [];
  const connectors: UnsysCanvasElement[] = [];
  if (nodeHosts.length === 1) {
    const node = nodeHosts[0]!;
    const rect = unsysCanvasNormalizedRect(node);
    if (rect) {
      const arrow = unsysCanvasFanStem(
        host,
        hostRect,
        node,
        rect.minX,
        (rect.minY + rect.maxY) / 2,
        mark,
        hostBounds as Array<{ id: string; type: "arrow" }>,
      );
      if (arrow) connectors.push(arrow);
    }
    return { connectors, hostBounds };
  }
  const stack = unsysCanvasContentBounds(settledNodes);
  if (!stack) return { connectors, hostBounds };
  const height = Math.max(1, stack.maxY - stack.minY);
  const barX = stack.minX - FAN_BRACKET_INSET;
  const [bracket] = convertToExcalidrawElements([
    {
      type: "line",
      x: barX,
      y: stack.minY,
      width: FAN_BRACKET_TICK,
      height,
      points: [
        [FAN_BRACKET_TICK, 0],
        [0, 0],
        [0, height],
        [FAN_BRACKET_TICK, height],
      ],
      customData: { [mark]: true, [UNSYS_CANVAS_FAN_BRACKET_KEY]: true },
    },
  ]);
  if (!bracket) return { connectors, hostBounds };
  const arrow = unsysCanvasFanStem(
    host,
    hostRect,
    bracket,
    barX,
    stack.minY + height / 2,
    mark,
    hostBounds as Array<{ id: string; type: "arrow" }>,
  );
  connectors.push(bracket);
  if (arrow) connectors.push(arrow);
  return { connectors, hostBounds };
}

/**
 * Keep the original mark and fan labeled nodes to the right, linked with one
 * stem into a vertical bracket around the stack. The new nodes stay unselected.
 */
export function fanUnsysCanvasLabeledNodes(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
  chunks: readonly string[],
  mark: UnsysCanvasFanMark,
): { scene: UnsysCanvasScene; split: boolean; parts: UnsysCanvasElement[] } {
  const current = serializeUnsysCanvasScene(scene);
  const labels = chunks.map((chunk) => String(chunk || "").replace(/\s+/g, " ").trim()).filter(Boolean);
  if (!labels.length) return { scene: current, split: false, parts: [] };
  const found = unsysCanvasFanHost(current, selectedElements);
  if (!found) return { scene: current, split: false, parts: [] };
  const { host, expanded } = found;
  const hostRect = unsysCanvasNormalizedRect(host) ?? {
    minX: Number(host.x) || 0,
    minY: Number(host.y) || 0,
    maxX: (Number(host.x) || 0) + Math.max(1, Number(host.width) || 0),
    maxY: (Number(host.y) || 0) + Math.max(1, Number(host.height) || 0),
  };
  const innerWidth = Math.min(
    UNSYS_CANVAS_TEXT_BOX_WIDTH,
    Math.max(140, hostRect.maxX - hostRect.minX),
  );
  const gapY = 12;
  const sizes = labels.map((chunk) => unsysCanvasEstimateNoteSize(chunk, innerWidth));
  const origins = unsysCanvasPlaceCardStack({
    boxes: sizes,
    obstacles: current.elements.filter((el) => !el.isDeleted),
    anchor: hostRect,
    gap: gapY,
  });
  const created: UnsysCanvasElement[] = [];
  labels.forEach((chunk, index) => {
    const origin = origins[index] ?? {
      x: hostRect.maxX + UNSYS_CANVAS_OVERLAP_GAP + 48,
      y: hostRect.minY + index * 80,
    };
    const note = unsysCanvasXaiNoteElements({
      text: chunk,
      x: origin.x,
      y: origin.y,
      width: innerWidth,
      label: unsysCanvasNoteLabel(unsysCanvasFanNoteKind(mark)),
      customData: { [mark]: true },
    });
    created.push(...note.elements);
  });
  if (!created.length) return { scene: current, split: false, parts: [] };
  const settledNodes = settleUnsysCanvasIncoming(
    created,
    current.elements.filter((el) => !el.isDeleted),
  );
  const nodeHosts = settledNodes.filter(
    (el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body",
  );
  const { connectors, hostBounds } = unsysCanvasFanConnectors(
    host,
    hostRect,
    settledNodes,
    nodeHosts,
    mark,
  );
  const hostNext = {
    ...host,
    boundElements: hostBounds,
    version: (Number(host.version) || 1) + 1,
  };
  const parts = [...settledNodes, ...connectors];
  return {
    scene: {
      ...current,
      elements: [
        ...current.elements.map((el) => (el.id === host.id ? hostNext : el)),
        ...parts,
      ],
      appState: {
        ...current.appState,
        selectedElementIds: Object.fromEntries(
          expanded.filter((el) => el.id && !el.isDeleted).map((el) => [el.id, true]),
        ),
      },
    },
    split: true,
    parts,
  };
}

export const UNSYS_CANVAS_QUESTIONS_COUNT = 3;

function cleanQuestionLine(raw: string): string {
  return String(raw || "")
    .replace(/^\s*(?:[-*]|\d+[.)]|Q\s*\d+[:.)]?)\s*/i, "")
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Pull exactly three follow-up questions from JSON or plain text. */
export function parseUnsysCanvasQuestions(raw: string | null | undefined): string[] {
  const source = String(raw || "").trim();
  const out: string[] = [];
  const push = (value: unknown) => {
    const text = cleanQuestionLine(String(value ?? ""));
    if (!text) return;
    const key = text.toLowerCase();
    if (out.some((item) => item.toLowerCase() === key)) return;
    out.push(text);
  };
  try {
    const arrayStart = source.indexOf("[");
    const objectStart = source.indexOf("{");
    if (arrayStart >= 0 && (objectStart < 0 || arrayStart < objectStart)) {
      const arrayEnd = source.lastIndexOf("]");
      if (arrayEnd > arrayStart) {
        const parsed = JSON.parse(source.slice(arrayStart, arrayEnd + 1));
        if (Array.isArray(parsed)) parsed.forEach(push);
      }
    }
    const start = source.indexOf("{");
    const end = source.lastIndexOf("}");
    const json = start >= 0 && end > start ? JSON.parse(source.slice(start, end + 1)) : null;
    const list =
      json && typeof json === "object"
        ? (json as { questions?: unknown; items?: unknown }).questions ??
          (json as { items?: unknown }).items
        : null;
    if (Array.isArray(list)) list.forEach(push);
    else if (json && typeof json === "object") {
      const text = String((json as { text?: unknown }).text || "");
      if (text) text.split(/\n+/).forEach(push);
    }
  } catch {
    /* fall through to prose */
  }
  if (out.length < UNSYS_CANVAS_QUESTIONS_COUNT) {
    source
      .split(/\n+/)
      .map(cleanQuestionLine)
      .filter((line) => line.endsWith("?") || /^(?:[-*]|\d+[.)]|Q\s*\d+)/i.test(line))
      .forEach(push);
  }
  if (out.length < UNSYS_CANVAS_QUESTIONS_COUNT) {
    source
      .split(/(?<=\?)\s+/)
      .map(cleanQuestionLine)
      .filter((line) => line.includes("?"))
      .forEach(push);
  }
  return out.slice(0, UNSYS_CANVAS_QUESTIONS_COUNT);
}

export function placeUnsysCanvasQuestionCards(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
  questions: readonly string[],
): { scene: UnsysCanvasScene; parts: UnsysCanvasElement[] } {
  const current = serializeUnsysCanvasScene(scene);
  const labels = questions.map(cleanQuestionLine).filter(Boolean).slice(0, UNSYS_CANVAS_QUESTIONS_COUNT);
  if (!labels.length) return { scene: current, parts: [] };
  const near = expandUnsysCanvasCommandSelection(current, selectedElements);
  return placeUnsysCanvasLabeledNotes({
    scene: current,
    labels,
    near,
    noteLabel: unsysCanvasNoteLabel("questions"),
    customData: { ileQuestions: true },
  });
}

/** Split a Do/run result into board cards when the reply is clearly multi-part. */
export function parseUnsysCanvasExecutionPieces(raw: string | null | undefined): string[] {
  const source = String(raw || "").trim();
  if (!source) return [];
  try {
    const start = source.indexOf("{");
    const end = source.lastIndexOf("}");
    if (start >= 0 && end > start) {
      const json = JSON.parse(source.slice(start, end + 1)) as Record<string, unknown>;
      for (const key of ["parts", "steps", "results"]) {
        const list = json[key];
        if (Array.isArray(list)) {
          const parts = list.map((item) => String(item ?? "").trim()).filter(Boolean);
          if (parts.length) return parts;
        }
      }
    }
  } catch {
    /* prose */
  }
  const numbered = source
    .split(/\n+/)
    .map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
  if (/^\s*(?:[-*]|\d+[.)])/m.test(source) && numbered.length >= 2) return numbered;
  const blocks = source
    .split(/\n{2,}|^\s*---\s*$/m)
    .map((block) => block.trim())
    .filter(Boolean);
  if (blocks.length >= 2) return blocks;
  return [source];
}

export function placeUnsysCanvasDrawReply(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
  payload: {
    text?: string | null;
    raw?: string | null;
    elements?: UnsysCanvasSkeleton[] | null;
    turnId?: string | null;
  },
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const near = expandUnsysCanvasCommandSelection(current, selectedElements);
  const text = stripLearnerFacingWrappers(String(payload.text || payload.raw || "").trim());
  const pieces = parseUnsysCanvasExecutionPieces(text);
  const extra = normalizeExtraSkeletons(payload.elements);
  if (pieces.length >= 2 && extra.length === 0) {
    return placeUnsysCanvasLabeledNotes({
      scene: current,
      labels: pieces,
      near,
      noteLabel: unsysCanvasNoteLabel("draw"),
      customData: { ileDraw: true, turnId: payload.turnId },
    }).scene;
  }
  if (!text && extra.length === 0) return current;
  const bounds = unsysCanvasContentBounds(near);
  return placeTurn(
    current,
    {
      text,
      elements: extra,
      turnId: payload.turnId,
      label: unsysCanvasNoteLabel("draw"),
    },
    {
      origin: {
        x: bounds?.maxX ?? TEXT_ORIGIN_X,
        y: bounds?.minY ?? TEXT_ORIGIN_Y,
      },
    },
  );
}

export function breakdownUnsysCanvasSelection(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): { scene: UnsysCanvasScene; split: boolean; parts: UnsysCanvasElement[] } {
  const current = serializeUnsysCanvasScene(scene);
  const expanded = expandUnsysCanvasCommandSelection(current, selectedElements);
  const target = unsysCanvasSplitTextTarget(current, expanded);
  if (!target) return { scene: current, split: false, parts: [] };
  const source = String(target.originalText || target.text || "");
  const chunks = unsysCanvasSplitTextChunks(source);
  if (chunks.length < 2) return { scene: current, split: false, parts: [] };
  return fanUnsysCanvasLabeledNodes(current, selectedElements, chunks, "ileBreakdown");
}

export type UnsysCanvasCommandAsk = {
  kind: UnsysCanvasAskKind;
  prompt: string;
};

export type UnsysCanvasCommandRun = {
  scene: UnsysCanvasScene;
  changed: boolean;
  parts: UnsysCanvasElement[];
  selected: UnsysCanvasElement[];
  prompt: string;
  ask: UnsysCanvasCommandAsk | null;
  notice: string | null;
};

function unsysCanvasCommandPrompt(action: UnsysCanvasCommandId): string {
  if (action === "simplify") return "Simplify";
  if (action === "refactor") return "Refactor";
  if (action === "draw") return "Do/run";
  if (action === "breakdown") return "Subdivide";
  if (action === "concepts") return "Concepts";
  if (action === "questions") return "Questions";
  return action;
}

export function unsysCanvasPlacedHarnessNext(
  scene: UnsysCanvasScene | null | undefined,
): { ids: string[]; texts: string[] } {
  const ids: string[] = [];
  const texts: string[] = [];
  const seenIds = new Set<string>();
  const seenTexts = new Set<string>();
  for (const el of serializeUnsysCanvasScene(scene).elements) {
    if (el.isDeleted || !el.customData?.ileHarnessNext) continue;
    const hiddenId = String(el.customData.ileHarnessNextId || "").trim();
    if (hiddenId && !seenIds.has(hiddenId)) {
      seenIds.add(hiddenId);
      ids.push(hiddenId);
    }
    if (el.customData[BOARD_INSTRUCTION_NOTE_KEY] !== "text") continue;
    const text = String(el.originalText || el.text || "").replace(/\s+/g, " ").trim();
    if (!text || seenTexts.has(text)) continue;
    seenTexts.add(text);
    texts.push(text);
  }
  return { ids, texts };
}

export function appendUnsysCanvasFocusNote(
  scene: UnsysCanvasScene | null | undefined,
  text: string | null | undefined,
  kind: "focus" | "next" = "focus",
  hiddenStateId?: string | null,
): { scene: UnsysCanvasScene; appended: UnsysCanvasElement[] } {
  const current = serializeUnsysCanvasScene(scene);
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return { scene: current, appended: [] };
  const nextId = String(hiddenStateId || "").trim();
  const note = unsysCanvasXaiNoteElements({
    text: clean,
    x: 0,
    y: 0,
    label: unsysCanvasNoteLabel(kind),
    customData: {
      author: "harness",
      ileHarnessFocus: kind === "focus",
      ileHarnessNext: kind === "next",
      ...(kind === "next" && nextId ? { ileHarnessNextId: nextId } : {}),
    },
  });
  const created = note.elements;
  if (!created.length) return { scene: current, appended: [] };
  const box = {
    width: note.width || UNSYS_CANVAS_TEXT_BOX_WIDTH,
    height: note.height || 80,
  };
  const origin = unsysCanvasEmptyNearbyOriginWithReserved({
    elements: current.elements,
    near: current.elements.filter((el) => !el.isDeleted),
    box,
  });
  const shifted = created.map((el) => ({ ...el, x: el.x + origin.x, y: el.y + origin.y }));
  const settled = settleUnsysCanvasIncoming(
    shifted,
    current.elements.filter((el) => !el.isDeleted),
  );
  return {
    scene: withUnsysCanvasAutoLayout({
      elements: [...current.elements, ...settled],
      appState: current.appState,
      files: current.files,
    }),
    appended: settled,
  };
}

export function removeUnsysCanvasSelection(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
): { scene: UnsysCanvasScene; removed: UnsysCanvasElement[] } {
  const current = serializeUnsysCanvasScene(scene);
  const liveSelected = unsysCanvasSelectedLive(current, selectedElements);
  if (!liveSelected.length) return { scene: current, removed: [] };
  const remove = new Set(liveSelected.map((el) => el.id));
  for (const el of current.elements) {
    if (typeof el.containerId === "string" && el.containerId && remove.has(el.containerId)) {
      remove.add(el.id);
    }
  }
  return {
    scene: {
      ...current,
      elements: current.elements.filter((el) => !remove.has(el.id)),
      appState: {
        ...current.appState,
        selectedElementIds: {},
      },
    },
    removed: current.elements.filter((el) => remove.has(el.id)),
  };
}

export function replaceUnsysCanvasSelection(
  scene: UnsysCanvasScene | null | undefined,
  selectedElements: readonly UnsysCanvasElement[] | null | undefined,
  payload: {
    text?: string | null;
    elements?: UnsysCanvasSkeleton[] | null;
    turnId?: string | null;
    label?: string | null;
  },
): UnsysCanvasScene {
  const current = serializeUnsysCanvasScene(scene);
  const liveSelected = unsysCanvasSelectedLive(current, selectedElements);
  const originElements = liveSelected.length
    ? liveSelected
    : (selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const text = stripLearnerFacingWrappers(String(payload.text || "").trim());
  const extra = normalizeExtraSkeletons(payload.elements);
  if (!text && extra.length === 0) return current;
  if (!originElements.length && !liveSelected.length) return current;
  const bounds = unsysCanvasContentBounds(originElements);
  return placeTurn(
    current,
    { text, elements: extra, turnId: payload.turnId, label: payload.label },
    {
      origin: {
        x: bounds?.minX ?? TEXT_ORIGIN_X,
        y: bounds?.minY ?? TEXT_ORIGIN_Y,
      },
      replaceIds: originElements.map((el) => el.id),
    },
  );
}

/**
 * Local result of a sidebar/dock command click.
 * Subdivide, Focus, and Next mutate now. Refactor drops the original marks
 * immediately, then asks XAI. Simplify, Do/run, Concepts, and Questions keep the
 * original and ask. A click that cannot run returns a short board notice instead of going silent.
 */
export function runUnsysCanvasCommand(input: {
  action: UnsysCanvasCommandId;
  scene: UnsysCanvasScene | null | undefined;
  selectedElements: readonly UnsysCanvasElement[] | null | undefined;
  focusText?: string | null;
  nextText?: string | null;
  nextSameAsHere?: boolean;
  nextHiddenStateId?: string | null;
}): UnsysCanvasCommandRun {
  const current = serializeUnsysCanvasScene(input.scene);
  const selected = expandUnsysCanvasCommandSelection(current, input.selectedElements);
  const prompt = unsysCanvasCommandPrompt(input.action);
  const idle = (notice: string | null, ask: UnsysCanvasCommandAsk | null = null): UnsysCanvasCommandRun => ({
    scene: current,
    changed: false,
    parts: [],
    selected,
    prompt,
    ask,
    notice,
  });
  if (input.action === "focus-latest" || input.action === "marker" || input.action === "clear-marker") {
    return idle(null);
  }
  if (input.action === "questions") {
    return idle(null, { kind: "questions", prompt });
  }
  if (!selected.length) {
    return idle(null);
  }
  if (input.action === "breakdown") {
    const result = breakdownUnsysCanvasSelection(current, selected);
    if (result.split) {
      const keep = unsysCanvasSelectedLive(result.scene, selected);
      return {
        scene: withUnsysCanvasAutoLayout(result.scene),
        changed: true,
        parts: keep,
        selected,
        prompt,
        ask: null,
        notice: null,
      };
    }
    const target = unsysCanvasSplitTextTarget(current, selected);
    return idle(
      target
        ? "Need at least two words to subdivide."
        : "Select text, or a labeled shape, to subdivide.",
    );
  }
  if (input.action === "refactor") {
    const stripped = removeUnsysCanvasSelection(current, selected);
    return {
      scene: withUnsysCanvasAutoLayout(stripped.scene),
      changed: stripped.removed.length > 0,
      parts: [],
      selected,
      prompt,
      ask: { kind: "refactor", prompt },
      notice: null,
    };
  }
  if (input.action === "simplify") {
    return idle(null, { kind: "simplify", prompt });
  }
  if (input.action === "concepts") {
    return idle(null, { kind: "concepts", prompt });
  }
  if (input.action === "draw") {
    return idle(null, { kind: "draw", prompt });
  }
  return idle(null);
}

/**
 * Join the selection into one mark.
 * Two or more text-bearing marks become one text block, in reading order.
 * Other selections share one Excalidraw group so they move together.
 */
