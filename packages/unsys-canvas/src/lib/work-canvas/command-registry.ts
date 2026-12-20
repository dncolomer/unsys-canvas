/**
 * Command registry: source of truth for catalog chrome, context extraction,
 * prompt construction, parse/validation, and board placement policy.
 *
 * Host extras use the same definition shape. The right-click menu should add a
 * row here (or via `commands`) rather than forking prompt files in the host.
 */
import {
  UNSYS_CANVAS_COMMANDS,
  expandUnsysCanvasCommandSelection,
  type UnsysCanvasAskKind,
  type UnsysCanvasCommandDef,
  type UnsysCanvasHostCommand,
  unsysCanvasCommandsFor,
} from "@/lib/work-canvas/work-canvas-commands";
import {
  buildUnsysCanvasCommandUserMessage,
  unsysCanvasXaiToolsInstruction,
  type UnsysCanvasWorkspaceInput,
} from "@/lib/work-canvas/work-canvas-prompts";
import {
  parseUnsysCanvasAskReply,
  parseUnsysCanvasCanvasTurn,
} from "@/lib/work-canvas/work-canvas-xai-parse";
import {
  assembleUnsysCanvasRichCommandContext,
  formatUnsysCanvasRichCommandContext,
  type UnsysCanvasMarkedExcerpt,
} from "@/lib/work-canvas/work-canvas-command-context";
import { parseUnsysCanvasRunVisuals } from "@/lib/work-canvas/work-canvas-run-visuals";
import type { UnsysCanvasMarkerStroke } from "@/lib/work-canvas/work-canvas-marker";
import type { UnsysCanvasFiles } from "@/lib/work-canvas/work-canvas-scene";
import {
  unsysCanvasCompactListing,
  unsysCanvasTurnContextMessage,
  unsysCanvasXaiFetchTimeout,
  unsysCanvasXaiMaxTokens,
  unsysCanvasXaiNeedsBoardContext,
} from "@/lib/work-canvas/work-canvas-xai";
import type { UnsysCanvasElement, UnsysCanvasScene, UnsysCanvasSkeleton } from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_COMMAND_SYSTEM_PROMPT = [
  "You sit beside the learner on a work canvas. Speak in complete, unhurried sentences. Be eloquent and plain.",
  "Answer the topic directly. Never mention canvas commands, origin, or placement.",
  "Never mention the host product, event names, or platform jargon.",
  "Write mathematics as LaTeX: $...$ inline and $$...$$ on its own line.",
  'Reply as JSON with a "text" field. Do not put JSON or code fences inside "text".',
].join(" ");

export type UnsysCanvasModelRole = "system" | "user" | "assistant";

export type UnsysCanvasModelMessage = {
  role: UnsysCanvasModelRole;
  content: string;
};

export type UnsysCanvasJsonSchema = {
  name: string;
  strict?: boolean;
  schema: Record<string, unknown>;
};

export type UnsysCanvasResponseFormat = "json" | "json_schema" | "text";

export type UnsysCanvasPlacementMode = "beside" | "replace";

/** Compact, validated mark used to build prompts. Not an open prompt field. */
export type UnsysCanvasContextElement = {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  /** Shape this text sits in (a caption), when it has one. */
  containerId?: string;
  /** Arrow ends: the marks an arrow starts from and points to. */
  startId?: string;
  endId?: string;
};

export type UnsysCanvasCommandContextPayload = {
  selectedElements: UnsysCanvasContextElement[];
  liveElements?: UnsysCanvasContextElement[];
  prompt?: string;
  boardLabel?: string;
  workspace?: UnsysCanvasWorkspaceInput | null;
  markedExcerpts?: UnsysCanvasMarkedExcerpt[];
  connectedElements?: UnsysCanvasContextElement[];
  nearbyElements?: UnsysCanvasContextElement[];
  boardSummary?: string;
  intent?: string;
};

export type UnsysCanvasCommandPrompt = {
  messages: UnsysCanvasModelMessage[];
  responseFormat: UnsysCanvasResponseFormat;
  jsonSchema?: UnsysCanvasJsonSchema;
  maxTokens: number;
  timeoutMs: number;
};

export type UnsysCanvasParsedCommandReply = {
  text: string;
  elements: UnsysCanvasSkeleton[] | null;
  origin: { x?: number; y?: number } | null;
  raw: string;
  files?: UnsysCanvasFiles;
};

export type UnsysCanvasCommandEventPayload = {
  id: string;
  inputs: {
    selectedElementIds: string[];
    prompt?: string;
  };
  outputs: {
    ok?: boolean;
    text?: string;
    addedElementIds?: string[];
    notice?: string | null;
    askKind?: UnsysCanvasAskKind | string | null;
    local?: boolean;
  } | null;
};

/**
 * One command. Built-ins and host extras share this shape.
 * Optional fields keep today's thin host extras (`id` + `label` + `run`) working.
 */
export type UnsysCanvasCommandDefinition = UnsysCanvasCommandDef & {
  gesture?: string | null;
  gestureHint?: string | null;
  /** Sidebar / right-click menu. Hidden model kinds (ask, check, …) are false. */
  catalog?: boolean;
  needsModel?: boolean;
  placement?: UnsysCanvasPlacementMode;
  /** Optional host gesture classifier id. */
  extractContext?: (input: UnsysCanvasCommandExtractInput) => UnsysCanvasCommandContextPayload;
  buildPrompt?: (context: UnsysCanvasCommandContextPayload) => UnsysCanvasCommandPrompt;
  parseResponse?: (raw: string) => UnsysCanvasParsedCommandReply;
};

export type UnsysCanvasCommandExtractInput = {
  scene: UnsysCanvasScene;
  selectedElements: readonly UnsysCanvasElement[];
  prompt?: string | null;
  workspace?: UnsysCanvasWorkspaceInput | null;
  markerStrokes?: readonly UnsysCanvasMarkerStroke[] | null;
};

export type UnsysCanvasCommandOverrideHooks = {
  extractContext?: (
    input: UnsysCanvasCommandExtractInput,
    defaultContext: UnsysCanvasCommandContextPayload,
  ) => UnsysCanvasCommandContextPayload;
  buildPrompt?: (
    context: UnsysCanvasCommandContextPayload,
    defaultPrompt: UnsysCanvasCommandPrompt,
  ) => UnsysCanvasCommandPrompt;
  parseResponse?: (raw: string, defaultParsed: UnsysCanvasParsedCommandReply) => UnsysCanvasParsedCommandReply;
};

export type UnsysCanvasCommandOverrides = Partial<Record<string, UnsysCanvasCommandOverrideHooks>>;

export const UNSYS_CANVAS_MODEL_COMMAND_IDS = [
  "ask",
  "draw",
  "simplify",
  "concepts",
  "check",
  "selective-compress",
  "refactor",
  "suggest-insight",
  "clear-overlaps",
  "declutter",
  "questions",
] as const;

export type UnsysCanvasModelCommandId = (typeof UNSYS_CANVAS_MODEL_COMMAND_IDS)[number];

const CONTEXT_TEXT_MAX = 2_000;
const CONTEXT_PROMPT_MAX = 4_000;
const CONTEXT_SELECTED_MAX = 64;
const CONTEXT_LIVE_MAX = 48;
const CONTEXT_ID_MAX = 80;

const ELEMENT_TYPES = new Set([
  "text",
  "freedraw",
  "rectangle",
  "diamond",
  "ellipse",
  "arrow",
  "line",
  "image",
  "frame",
  "embeddable",
]);

function finiteNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function clipText(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function compactUnsysCanvasContextElement(
  el: Partial<UnsysCanvasElement> | UnsysCanvasContextElement | null | undefined,
): UnsysCanvasContextElement | null {
  if (!el || typeof el !== "object") return null;
  const id = String(el.id || "").trim().slice(0, CONTEXT_ID_MAX);
  const type = String(el.type || "").trim().slice(0, 32);
  if (!id || !type || !ELEMENT_TYPES.has(type)) return null;
  const text = clipText(
    "originalText" in el ? (el as UnsysCanvasElement).originalText || el.text : el.text,
    CONTEXT_TEXT_MAX,
  );
  const compact: UnsysCanvasContextElement = {
    id,
    type,
    x: finiteNumber(el.x),
    y: finiteNumber(el.y),
  };
  if (el.width != null) compact.width = finiteNumber(el.width);
  if (el.height != null) compact.height = finiteNumber(el.height);
  if (text) compact.text = text;
  const rec = el as Record<string, unknown>;
  const containerId = typeof rec.containerId === "string" ? rec.containerId.trim().slice(0, CONTEXT_ID_MAX) : "";
  if (containerId) compact.containerId = containerId;
  const edge = (key: "startBinding" | "endBinding"): string => {
    const value = rec[key];
    const id = value && typeof value === "object" ? (value as { elementId?: unknown }).elementId : null;
    return typeof id === "string" ? id.trim().slice(0, CONTEXT_ID_MAX) : "";
  };
  const startId = typeof rec.startId === "string" ? rec.startId.trim().slice(0, CONTEXT_ID_MAX) : edge("startBinding");
  const endId = typeof rec.endId === "string" ? rec.endId.trim().slice(0, CONTEXT_ID_MAX) : edge("endBinding");
  if (startId) compact.startId = startId;
  if (endId) compact.endId = endId;
  return compact;
}

function compactList(
  elements: readonly unknown[] | null | undefined,
  max: number,
): UnsysCanvasContextElement[] {
  const out: UnsysCanvasContextElement[] = [];
  for (const item of elements ?? []) {
    const compact = compactUnsysCanvasContextElement(item as UnsysCanvasElement);
    if (!compact) continue;
    out.push(compact);
    if (out.length >= max) break;
  }
  return out;
}

function asSceneFromContext(context: UnsysCanvasCommandContextPayload): UnsysCanvasScene {
  const live = context.liveElements?.length ? context.liveElements : context.selectedElements;
  return {
    elements: live as unknown as UnsysCanvasElement[],
    appState: {},
    files: {},
  };
}

function asSelectedFromContext(context: UnsysCanvasCommandContextPayload): UnsysCanvasElement[] {
  return context.selectedElements as unknown as UnsysCanvasElement[];
}

export function extractUnsysCanvasCommandContext(input: {
  commandId: string;
  scene: UnsysCanvasScene | null | undefined;
  selectedElements: readonly UnsysCanvasElement[] | null | undefined;
  prompt?: string | null;
  workspace?: UnsysCanvasWorkspaceInput | null;
  markerStrokes?: readonly UnsysCanvasMarkerStroke[] | null;
}): UnsysCanvasCommandContextPayload {
  const scene = input.scene ?? { elements: [], appState: {}, files: {} };
  const selected = expandUnsysCanvasCommandSelection(scene, input.selectedElements);
  const payload: UnsysCanvasCommandContextPayload = {
    selectedElements: compactList(selected, CONTEXT_SELECTED_MAX),
  };
  if (unsysCanvasXaiNeedsBoardContext(input.commandId)) {
    payload.liveElements = compactList(
      (scene.elements ?? []).filter((el) => el && !el.isDeleted),
      CONTEXT_LIVE_MAX,
    );
  }
  const prompt = clipText(input.prompt, CONTEXT_PROMPT_MAX);
  if (prompt) payload.prompt = prompt;
  if (input.workspace) payload.workspace = input.workspace;
  const rich = assembleUnsysCanvasRichCommandContext({
    commandId: input.commandId,
    scene,
    selectedElements: selected,
    markerStrokes: input.markerStrokes,
  });
  if (rich.markedExcerpts.length) payload.markedExcerpts = rich.markedExcerpts;
  if (rich.connectedElements.length) {
    payload.connectedElements = rich.connectedElements as UnsysCanvasContextElement[];
  }
  if (rich.nearbyElements.length) {
    payload.nearbyElements = rich.nearbyElements as UnsysCanvasContextElement[];
  }
  if (rich.boardSummary) payload.boardSummary = rich.boardSummary;
  if (rich.intent) payload.intent = rich.intent;
  return payload;
}

function defaultParse(raw: string, commandId?: string): UnsysCanvasParsedCommandReply {
  const parsed = parseUnsysCanvasAskReply(raw);
  const turn = parseUnsysCanvasCanvasTurn(raw);
  if (commandId === "draw") {
    const visual = parseUnsysCanvasRunVisuals(raw);
    const elements = visual.elements.length ? visual.elements : parsed.canvasElements;
    return {
      text: visual.text || parsed.message,
      elements,
      origin: turn.origin ?? null,
      raw: parsed.raw,
      files: Object.keys(visual.files).length ? visual.files : undefined,
    };
  }
  return {
    text: parsed.message,
    elements: parsed.canvasElements,
    origin: turn.origin ?? null,
    raw: parsed.raw,
  };
}

function defaultBuildPrompt(
  commandId: string,
  context: UnsysCanvasCommandContextPayload,
): UnsysCanvasCommandPrompt {
  const kind = commandId as UnsysCanvasAskKind;
  const scene = asSceneFromContext(context);
  const selected = asSelectedFromContext(context);
  const rich = formatUnsysCanvasRichCommandContext({
    intent: context.intent,
    markedExcerpts: context.markedExcerpts,
    connectedElements: context.connectedElements,
    nearbyElements: context.nearbyElements,
    boardSummary: context.boardSummary,
  });
  const userText = [
    buildUnsysCanvasCommandUserMessage({
      kind,
      prompt: context.prompt,
      selectedElements: selected,
      scene,
      workspace: context.workspace,
    }),
    rich,
    unsysCanvasXaiNeedsBoardContext(kind)
      ? unsysCanvasTurnContextMessage(scene, {
          kind,
          boardLabel: context.boardLabel,
          workspace: context.workspace,
        })
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const tools =
    commandId === "draw" ? unsysCanvasXaiToolsInstruction() : unsysCanvasXaiToolsInstruction();
  const system = `${UNSYS_CANVAS_COMMAND_SYSTEM_PROMPT} ${tools}`;
  return {
    messages: [
      { role: "system", content: system },
      { role: "user", content: userText },
    ],
    responseFormat: "json",
    maxTokens: unsysCanvasXaiMaxTokens(kind),
    timeoutMs: unsysCanvasXaiFetchTimeout(kind),
  };
}

const MODEL_KIND_LABEL: Record<string, string> = {
  ask: "Ask",
  check: "Check",
  "selective-compress": "Compress",
  "suggest-insight": "Suggest insight",
  "clear-overlaps": "Clear overlaps",
  declutter: "Declutter",
};

function hiddenModelDef(id: UnsysCanvasModelCommandId): UnsysCanvasCommandDefinition {
  return {
    id,
    label: MODEL_KIND_LABEL[id] ?? id,
    tooltip: MODEL_KIND_LABEL[id] ?? id,
    shortcut: "",
    needsSelection: id !== "ask",
    boardOnly: false,
    replacesSelection: id === "refactor" || id === "selective-compress",
    catalog: false,
    needsModel: true,
    placement: id === "refactor" || id === "selective-compress" ? "replace" : "beside",
    extractContext: (input) =>
      extractUnsysCanvasCommandContext({
        commandId: id,
        scene: input.scene,
        selectedElements: input.selectedElements,
        prompt: input.prompt,
        workspace: input.workspace,
        markerStrokes: input.markerStrokes,
      }),
    buildPrompt: (context) => defaultBuildPrompt(id, context),
    parseResponse: (raw) => defaultParse(raw, id),
  };
}

function catalogDef(command: (typeof UNSYS_CANVAS_COMMANDS)[number]): UnsysCanvasCommandDefinition {
  const needsModel =
    command.id !== "breakdown" &&
    command.id !== "focus-latest" &&
    command.id !== "marker" &&
    command.id !== "clear-marker";
  return {
    ...command,
    catalog: true,
    needsModel,
    placement: command.replacesSelection ? "replace" : "beside",
    extractContext: (input) =>
      extractUnsysCanvasCommandContext({
        commandId: command.id,
        scene: input.scene,
        selectedElements: input.selectedElements,
        prompt: input.prompt,
        workspace: input.workspace,
        markerStrokes: input.markerStrokes,
      }),
    buildPrompt: needsModel ? (context) => defaultBuildPrompt(command.id, context) : undefined,
    parseResponse: (raw) => defaultParse(raw, command.id),
  };
}

const BUILTIN_BY_ID = new Map<string, UnsysCanvasCommandDefinition>();

for (const command of UNSYS_CANVAS_COMMANDS) {
  BUILTIN_BY_ID.set(command.id, catalogDef(command));
}
for (const id of UNSYS_CANVAS_MODEL_COMMAND_IDS) {
  if (!BUILTIN_BY_ID.has(id)) BUILTIN_BY_ID.set(id, hiddenModelDef(id));
}

function extraToDefinition(extra: UnsysCanvasHostCommandSpec): UnsysCanvasCommandDefinition {
  const id = String(extra.id || "").trim();
  const needsModel = Boolean(extra.buildPrompt) || extra.needsModel === true;
  return {
    id,
    label: extra.label,
    tooltip: extra.tooltip ?? extra.label,
    shortcut: extra.shortcut ?? "",
    needsSelection: extra.needsSelection ?? false,
    boardOnly: false,
    replacesSelection: false,
    slash: extra.slash,
    run: extra.run,
    catalog: extra.catalog !== false,
    needsModel,
    placement: extra.placement ?? "beside",
    gesture: extra.gesture,
    gestureHint: extra.gestureHint,
    extractContext:
      extra.extractContext ??
      ((input) =>
        extractUnsysCanvasCommandContext({
          commandId: id,
          scene: input.scene,
          selectedElements: input.selectedElements,
          prompt: input.prompt,
          workspace: input.workspace,
          markerStrokes: input.markerStrokes,
        })),
    buildPrompt: extra.buildPrompt,
    parseResponse: extra.parseResponse ?? ((raw) => defaultParse(raw, id)),
  };
}

export type UnsysCanvasHostCommandSpec = UnsysCanvasHostCommand &
  Partial<
    Pick<
      UnsysCanvasCommandDefinition,
      "extractContext" | "buildPrompt" | "parseResponse"
    >
  >;

export function listUnsysCanvasCommandDefinitions(
  extras: readonly UnsysCanvasHostCommandSpec[] = [],
): UnsysCanvasCommandDefinition[] {
  const out: UnsysCanvasCommandDefinition[] = [...BUILTIN_BY_ID.values()];
  const seen = new Set(out.map((command) => command.id));
  for (const extra of extras) {
    const id = String(extra?.id || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(extraToDefinition(extra));
  }
  return out;
}

export function getUnsysCanvasCommand(
  id: string | null | undefined,
  extras: readonly UnsysCanvasHostCommandSpec[] = [],
): UnsysCanvasCommandDefinition | null {
  const key = String(id || "").trim();
  if (!key) return null;
  const extra = extras.find((command) => String(command?.id || "").trim() === key);
  if (extra) return extraToDefinition(extra);
  return BUILTIN_BY_ID.get(key) ?? null;
}

export function isUnsysCanvasKnownCommandId(
  id: string | null | undefined,
  extras: readonly UnsysCanvasHostCommandSpec[] = [],
): boolean {
  return getUnsysCanvasCommand(id, extras) != null;
}

export function buildUnsysCanvasCommandPrompt(
  commandId: string,
  context: UnsysCanvasCommandContextPayload,
  extras: readonly UnsysCanvasHostCommandSpec[] = [],
): UnsysCanvasCommandPrompt {
  const command = getUnsysCanvasCommand(commandId, extras);
  if (!command) {
    throw new Error(`Unknown canvas command: ${commandId}`);
  }
  if (command.buildPrompt) return command.buildPrompt(context);
  return defaultBuildPrompt(commandId, context);
}

export function parseUnsysCanvasCommandResponse(
  commandId: string,
  raw: string,
  extras: readonly UnsysCanvasHostCommandSpec[] = [],
): UnsysCanvasParsedCommandReply {
  const command = getUnsysCanvasCommand(commandId, extras);
  const parse = command?.parseResponse ?? defaultParse;
  return parse(raw);
}

export function unsysCanvasCommandPlacement(id: string | null | undefined): UnsysCanvasPlacementMode {
  return String(id || "").trim() === "refactor" ? "replace" : "beside";
}

export function unsysCanvasCommandEventInputs(input: {
  commandId: string;
  selectedElements?: readonly { id?: string | null }[] | null;
  prompt?: string | null;
}): UnsysCanvasCommandEventPayload["inputs"] {
  const selectedElementIds = (input.selectedElements ?? [])
    .map((el) => String(el?.id || "").trim())
    .filter(Boolean);
  const prompt = String(input.prompt || "").trim();
  return prompt ? { selectedElementIds, prompt } : { selectedElementIds };
}

/** UI catalog (sidebar, right-click menu, cheat sheet). Host extras included. */
export function unsysCanvasCatalogCommands(
  extras: readonly UnsysCanvasHostCommand[] = [],
): UnsysCanvasCommandDef[] {
  return unsysCanvasCommandsFor(null, extras);
}

export function unsysCanvasGestureCommandId(gesture: string | null | undefined): string | null {
  const kind = String(gesture || "").trim();
  if (!kind) return null;
  for (const command of UNSYS_CANVAS_COMMANDS) {
    if (command.gesture === kind) return command.id;
  }
  return null;
}
