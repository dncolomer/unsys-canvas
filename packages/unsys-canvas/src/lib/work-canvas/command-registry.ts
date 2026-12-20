/**
 * Command registry: source of truth for catalog chrome, context extraction,
 * prompt construction, parse/validation, and board placement policy.
 *
 * Host extras use the same definition shape. A Pretty command, extra laser
 * gestures, or the right-click menu should add a row here (or via `commands`) rather than
 * forking prompt files in the host.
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
  UNSYS_CANVAS_PRETTY_SYSTEM_PROMPT,
  unsysCanvasXaiToolsInstruction,
  type UnsysCanvasWorkspaceInput,
} from "@/lib/work-canvas/work-canvas-prompts";
import {
  parseUnsysCanvasAskReply,
  parseUnsysCanvasCanvasTurn,
} from "@/lib/work-canvas/work-canvas-xai-parse";
import {
  unsysCanvasCompactListing,
  unsysCanvasTurnContextMessage,
  unsysCanvasXaiFetchTimeout,
  unsysCanvasXaiMaxTokens,
  unsysCanvasXaiNeedsBoardContext,
} from "@/lib/work-canvas/work-canvas-xai";
import type { UnsysCanvasElement, UnsysCanvasScene, UnsysCanvasSkeleton } from "@/lib/work-canvas/work-canvas-scene";
import {
  compactUnsysCanvasSpatialFields,
  formatUnsysCanvasSpatialContext,
} from "@/lib/work-canvas/work-canvas-spatial-graph";
import {
  buildUnsysCanvasLensUserMessage,
  isUnsysCanvasGhostCommand,
  unsysCanvasLensPrompt,
} from "@/lib/work-canvas/work-canvas-lenses";
import {
  extractUnsysCanvasMathExpression,
  UNSYS_CANVAS_MATH_TRANSLATE_ID,
  UNSYS_CANVAS_MATH_TRANSLATE_SYSTEM,
  unsysCanvasMathTranslatePrompt,
} from "@/lib/work-canvas/work-canvas-math-prompt";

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
  author?: "USER" | "AI";
  strokeColor?: string;
  strokeStyle?: string;
  groupId?: string;
  frameId?: string;
  ghost?: boolean;
  bound?: boolean;
};

export type UnsysCanvasCommandContextPayload = {
  selectedElements: UnsysCanvasContextElement[];
  liveElements?: UnsysCanvasContextElement[];
  prompt?: string;
  boardLabel?: string;
  workspace?: UnsysCanvasWorkspaceInput | null;
  spatialGraph?: string;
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
  /** Laser / pointer classifier id. Pretty/new gestures add a new kind here. */
  extractContext?: (input: {
    scene: UnsysCanvasScene;
    selectedElements: readonly UnsysCanvasElement[];
    prompt?: string | null;
    workspace?: UnsysCanvasWorkspaceInput | null;
  }) => UnsysCanvasCommandContextPayload;
  buildPrompt?: (context: UnsysCanvasCommandContextPayload) => UnsysCanvasCommandPrompt;
  parseResponse?: (raw: string) => UnsysCanvasParsedCommandReply;
};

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
  "connect",
  "poke",
  "lens-first-principles",
  "lens-steelman",
  "lens-falsify",
  "lens-example",
  "crystallize",
  "unpack",
  "fork-ghosts",
  "distill-seed",
  "tension-probe",
  "math-translate",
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
  const spatial = compactUnsysCanvasSpatialFields(el);
  if (spatial.author) compact.author = spatial.author;
  if (spatial.strokeColor) compact.strokeColor = spatial.strokeColor;
  if (spatial.strokeStyle) compact.strokeStyle = spatial.strokeStyle;
  if (spatial.groupId) compact.groupId = spatial.groupId;
  if (spatial.frameId) compact.frameId = spatial.frameId;
  if (spatial.ghost) compact.ghost = true;
  if (spatial.bound) compact.bound = true;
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
  const graph = formatUnsysCanvasSpatialContext(
    scene.elements ?? [],
    selected.map((el) => el.id),
  );
  if (graph && graph !== "(none)") payload.spatialGraph = graph.slice(0, 12_000);
  return payload;
}

function defaultParse(raw: string): UnsysCanvasParsedCommandReply {
  const parsed = parseUnsysCanvasAskReply(raw);
  const turn = parseUnsysCanvasCanvasTurn(raw);
  return {
    text: parsed.message,
    elements: parsed.canvasElements,
    origin: turn.origin ?? null,
    raw: parsed.raw,
  };
}

function mathTranslateParse(raw: string): UnsysCanvasParsedCommandReply {
  const expression = extractUnsysCanvasMathExpression(raw) || "";
  return { text: expression, elements: null, origin: null, raw };
}

function defaultBuildPrompt(
  commandId: string,
  context: UnsysCanvasCommandContextPayload,
): UnsysCanvasCommandPrompt {
  if (commandId === UNSYS_CANVAS_MATH_TRANSLATE_ID) {
    return unsysCanvasMathTranslatePrompt(context.prompt || "");
  }
  const kind = commandId as UnsysCanvasAskKind;
  const scene = asSceneFromContext(context);
  const selected = asSelectedFromContext(context);
  const lens = unsysCanvasLensPrompt(commandId);
  const steer = lens
    ? String(context.prompt || "")
        .replace(lens, "")
        .replace(/^\s*Steer:\s*/i, "")
        .trim()
    : "";
  const userText = [
    lens
      ? [
          buildUnsysCanvasLensUserMessage({
            kind: commandId,
            selectedElements: selected,
            liveElements: scene.elements,
            workspace: context.workspace,
          }),
          steer ? `Steer: ${steer}` : "",
        ]
          .filter(Boolean)
          .join("\n\n")
      : buildUnsysCanvasCommandUserMessage({
          kind,
          prompt: context.prompt,
          selectedElements: selected,
          scene,
          workspace: context.workspace,
        }),
    context.spatialGraph ? `Structured spatial context:\n${context.spatialGraph}` : "",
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
  const system =
    kind === "pretty"
      ? UNSYS_CANVAS_PRETTY_SYSTEM_PROMPT
      : commandId === UNSYS_CANVAS_MATH_TRANSLATE_ID
        ? UNSYS_CANVAS_MATH_TRANSLATE_SYSTEM
        : `${UNSYS_CANVAS_COMMAND_SYSTEM_PROMPT} ${unsysCanvasXaiToolsInstruction()}`;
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
  connect: "Connect",
  poke: "Stress-test",
  "lens-first-principles": "First principles",
  "lens-steelman": "Steelman critic",
  "lens-falsify": "Falsification",
  "lens-example": "Worked example",
  crystallize: "Crystallize",
  unpack: "Unpack",
  "fork-ghosts": "Fork ghosts",
  "distill-seed": "Next session seed",
  "tension-probe": "Tension probe",
  "math-translate": "Math",
};

function hiddenModelDef(id: UnsysCanvasModelCommandId): UnsysCanvasCommandDefinition {
  return {
    id,
    label: MODEL_KIND_LABEL[id] ?? id,
    tooltip: MODEL_KIND_LABEL[id] ?? id,
    shortcut: "",
    needsSelection: id !== "ask" && id !== UNSYS_CANVAS_MATH_TRANSLATE_ID,
    boardOnly: false,
    replacesSelection: id === "refactor" || id === "selective-compress",
    catalog: false,
    needsModel: true,
    placement: id === "refactor" || id === "selective-compress" ? "replace" : isUnsysCanvasGhostCommand(id) ? "beside" : "beside",
    extractContext: (input) =>
      extractUnsysCanvasCommandContext({
        commandId: id,
        scene: input.scene,
        selectedElements: input.selectedElements,
        prompt: input.prompt,
        workspace: input.workspace,
      }),
    buildPrompt: (context) => defaultBuildPrompt(id, context),
    parseResponse: id === UNSYS_CANVAS_MATH_TRANSLATE_ID ? mathTranslateParse : defaultParse,
  };
}

function catalogDef(command: (typeof UNSYS_CANVAS_COMMANDS)[number]): UnsysCanvasCommandDefinition {
  const needsModel = command.id !== "breakdown" && command.id !== "focus-latest";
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
      }),
    buildPrompt: needsModel ? (context) => defaultBuildPrompt(command.id, context) : undefined,
    parseResponse: defaultParse,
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
        })),
    buildPrompt: extra.buildPrompt,
    parseResponse: extra.parseResponse ?? defaultParse,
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

/** UI catalog (sidebar, right-click menu, cheat sheet) — extras included. */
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
