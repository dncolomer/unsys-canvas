/**
 * Work-canvas prompt text: drawing-tool instruction, domain prefix, and command user messages.
 * Leaf module. Types from the scene module are erased at runtime.
 */
import {
  assemblePromptWorkspaceContext,
  type PromptWorkspaceContext,
  type PromptWorkspaceContextInput,
} from "@/lib/prompt-session-context";
import type { UnsysCanvasElement, UnsysCanvasScene } from "@/lib/work-canvas/work-canvas-scene";
import type { UnsysCanvasAskKind } from "@/lib/work-canvas/work-canvas-commands";

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return { ...(value as Record<string, unknown>) };
}

/** Excalidraw drawing tools that map to Learn work-canvas event. */
export const UNSYS_CANVAS_DRAWING_TOOLS = [
  "text",
  "freedraw",
  "rectangle",
  "diamond",
  "ellipse",
  "arrow",
  "line",
  "image",
  "eraser",
  "frame",
  "selection",
] as const;

export type UnsysCanvasDrawingTool = (typeof UNSYS_CANVAS_DRAWING_TOOLS)[number];

/** Scene primitives XAI may emit in JSON "elements" (eraser/selection are learner-only). */
export const UNSYS_CANVAS_CANVAS_SHAPE_TYPES = [
  "text",
  "freedraw",
  "rectangle",
  "diamond",
  "ellipse",
  "arrow",
  "line",
  "frame",
  "image",
] as const;

export type UnsysCanvasCanvasShapeType = (typeof UNSYS_CANVAS_CANVAS_SHAPE_TYPES)[number];

/** Turn + system instruction: tools on the board and how to draw them in JSON. */
export function unsysCanvasXaiToolsInstruction(): string {
  const tools = UNSYS_CANVAS_DRAWING_TOOLS.join(", ");
  const shapes = UNSYS_CANVAS_CANVAS_SHAPE_TYPES.filter((type) => type !== "image").join(", ");
  return [
    `EXCALIDRAW DRAWING TOOLS on this board (name these when routing work): ${tools}.`,
    `A schematic is rare. Add JSON "elements" (types: ${shapes}) only when a diagram is truly necessary: the topic is spatial, structural, geometric, or a relationship the learner cannot see from sentences.`,
    `For an ordinary explanation, definition, question, or worked step, omit "elements" or send an empty array. Do not draw a flowchart, box diagram, or extra shape by default.`,
    "Skip eraser and selection — those are learner tools only. Skip image unless you already have a fileId.",
    `Reply as JSON: {"text":"<coaching reply, placed as a Work note>","textWidth":number,"elements":[]}.`,
    `"text" is what the learner reads on the board as a Work note (same card as the opening prompt). Answer the topic directly: complete unhurried sentences, eloquent and plain, easy to start from, with no headings, bullets, or compressed exam stems. Write mathematics as LaTeX: $...$ inline and $$...$$ on its own line. Never mention Check/ask, commands, origin, placement, or that a question sits in the right place. Never mention event, platform jargon, or the host product. Do not put JSON, code fences, or element arrays inside "text".`,
    `"textWidth" is the coaching note width in pixels. Choose it for this reply so the note fits the cluster. Do not reuse one width every time.`,
    `Include "elements" only for that necessary diagram (${shapes}). Arrows/lines/freedraw may include "points":[[x,y],...]. Labeled boxes become Work notes via "label":{"text":"..."}. Always include "text". Never mention this JSON format to the learner.`,
  ].join(" ");
}

export function unsysCanvasSelectionSummary(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): string {
  const live = (elements ?? []).filter((el) => !el.isDeleted);
  if (!live.length) return "(none)";
  return live
    .map((el) => {
      if (el.type === "text" && el.text) {
        const text = String(el.text).replace(/\s+/g, " ").trim().slice(0, 280);
        return `[text] ${text}`;
      }
      return `[${el.type}] at (${Math.round(el.x)}, ${Math.round(el.y)})`;
    })
    .join("\n");
}

export type UnsysCanvasWorkspaceInput = PromptWorkspaceContextInput;

/** Stay-on-domain line attached to seed/ask/turn prompts so XAI does not drift. */
export const UNSYS_CANVAS_STAY_ON_DOMAIN =
  "Stay on this workspace and focused-block domain. Do not invent unrelated topics.";

export function unsysCanvasWorkspaceFromChatBody(body: {
  workspaceContext?: unknown;
  workspaceTitle?: unknown;
  workspaceGoal?: unknown;
  workspaceDescription?: unknown;
  blockTitle?: unknown;
  blockDescription?: unknown;
  chapterDescription?: unknown;
  activeStepDescription?: unknown;
  problem?: unknown;
  notes?: unknown;
  focusedBlockId?: unknown;
  rootTopic?: unknown;
} | null | undefined): PromptWorkspaceContextInput {
  const rec = asRecord(body);
  const nested = asRecord(rec.workspaceContext);
  const str = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const t = value.replace(/\s+/g, " ").trim();
    return t || null;
  };
  const pick = (key: string, fallback?: unknown): string | null =>
    str(nested[key]) || str(rec[key]) || str(fallback);
  const files = Array.isArray(nested.files)
    ? nested.files
    : Array.isArray(rec.files)
      ? rec.files
      : undefined;
  const blocks = Array.isArray(nested.blocks)
    ? nested.blocks
    : Array.isArray(rec.blocks)
      ? rec.blocks
      : undefined;
  const unusableCells = Array.isArray(nested.unusableCells)
    ? nested.unusableCells
    : Array.isArray(rec.unusableCells)
      ? rec.unusableCells
      : undefined;
  const blockLocalContext = nested.blockLocalContext ?? rec.blockLocalContext ?? undefined;
  return {
    workspaceTitle: pick("workspaceTitle", rec.problem),
    rootTopic: pick("rootTopic"),
    workspaceGoal: pick("workspaceGoal"),
    workspaceDescription: pick("workspaceDescription"),
    notes: pick("notes"),
    blockTitle: pick("blockTitle"),
    blockDescription: pick("blockDescription"),
    chapterDescription: pick("chapterDescription", rec.activeStepDescription),
    focusedBlockId: pick("focusedBlockId"),
    files: files as PromptWorkspaceContextInput["files"],
    blocks: blocks as PromptWorkspaceContextInput["blocks"],
    blockLocalContext: blockLocalContext as PromptWorkspaceContextInput["blockLocalContext"],
    unusableCells: unusableCells as PromptWorkspaceContextInput["unusableCells"],
    scoutArtifacts:
      (nested.scoutArtifacts as PromptWorkspaceContextInput["scoutArtifacts"]) ??
      (rec.scoutArtifacts as PromptWorkspaceContextInput["scoutArtifacts"]) ??
      null,
  };
}

export function unsysCanvasDomainContextBlock(
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null,
): string {
  if (!workspace) return "";
  const assembled =
    "contextBlock" in workspace && typeof workspace.contextBlock === "string"
      ? workspace
      : assemblePromptWorkspaceContext(workspace);
  const trimmed = String(assembled.contextBlock || "").trim();
  if (!trimmed) return "";
  if (trimmed.includes(UNSYS_CANVAS_STAY_ON_DOMAIN)) return trimmed;
  return `${trimmed}\n${UNSYS_CANVAS_STAY_ON_DOMAIN}`;
}

export function unsysCanvasWithDomainPrefix(
  body: string,
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null,
): string {
  const domain = unsysCanvasDomainContextBlock(workspace);
  if (!domain) return body;
  return `${domain}\n\n${body}`;
}

export function buildUnsysCanvasAskUserMessage(input: {
  prompt: string;
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const prompt = String(input.prompt || "").trim();
  const live = (input.selectedElements ?? []).filter((el) => !el.isDeleted);
  const body = !live.length
    ? `Answer this question directly. Do not mention Check/ask, commands, or placement.\n\nQuestion:\n${prompt}`
    : `Answer this question about the selected Work canvas elements. Do not mention Check/ask, commands, or placement.\n\nQuestion:\n${prompt}\n\nSelected elements:\n${unsysCanvasSelectionSummary(live)}`;
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export const UNSYS_CANVAS_COMPRESS_WORK_PROMPT =
  "Compress this Work canvas into one concise knowledge summary. Distill every mark, note, and relation into a single dense takeaway. Stay on the workspace/block domain. Do not invent unrelated topics.";

function unsysCanvasCommandSelectionListing(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): string {
  const live = (elements ?? []).filter((el) => el && !el.isDeleted);
  if (!live.length) return "(none)";
  return live
    .map((el) => {
      const text = String(el.originalText || el.text || "").replace(/\s+/g, " ").trim();
      const head = `id=${el.id} type=${el.type} x=${Math.round(Number(el.x) || 0)} y=${Math.round(Number(el.y) || 0)}`;
      const rec = el as Record<string, unknown>;
      const rel = [
        typeof rec.containerId === "string" && rec.containerId ? `inside=${rec.containerId}` : "",
        typeof rec.startId === "string" && rec.startId ? `from=${rec.startId}` : "",
        typeof rec.endId === "string" && rec.endId ? `to=${rec.endId}` : "",
      ]
        .filter(Boolean)
        .join(" ");
      const lead = rel ? `${head} ${rel}` : head;
      return text ? `${lead} text=${JSON.stringify(text)}` : lead;
    })
    .join("\n");
}

export function buildUnsysCanvasSelectiveCompressUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const body = [
    "Compress only the selected Work canvas marks into one dense knowledge summary.",
    "Distill those marks into a single takeaway that preserves their essential claims and relations.",
    "The summary replaces only the selected marks. Every unselected mark stays in place.",
    "Do not add new topics.",
    "",
    "Selected elements:",
    unsysCanvasCommandSelectionListing(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export function buildUnsysCanvasRefactorUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const body = [
    "Refactor the selected Work canvas marks.",
    "Rewrite them as one clearer thing that keeps the same meaning.",
    "The selected marks will be deleted and replaced by your reply. Unselected marks stay.",
    "Put the replacement in \"text\". Add JSON \"elements\" only if the rewrite needs a diagram.",
    "",
    "Selected elements:",
    unsysCanvasCommandSelectionListing(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export function buildUnsysCanvasSuggestInsightUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const body = [
    "Suggest one insight from the selected Work canvas marks.",
    "Write a single sentence the learner could later craft as an insight. It is only a suggestion placed on the canvas.",
    "Do not evaluate it, do not save it, and do not submit it.",
    "Leave the selected marks unchanged.",
    "",
    "Selected elements:",
    unsysCanvasCommandSelectionListing(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export function buildUnsysCanvasDrawUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const body = [
    "Work the highlighted problem. Carry it out, compute it, or show the result.",
    "Leave the selected marks in place. Put the worked result in \"text\".",
    "Add JSON \"elements\" when a diagram, table, or steps on the board help. A sentence-only result is fine when a diagram would not help.",
    "Do not repeat the prompt. Do not mention commands or placement.",
    "",
    "Selected elements:",
    unsysCanvasCommandSelectionListing(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export function buildUnsysCanvasCheckUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const body = [
    "Check the selected work.",
    "Say what holds and what to fix, in a few unhurried sentences. Stay on this topic.",
    "Leave the selected marks in place. The check is the reply text.",
    "Answer directly. Do not mention Check/ask, commands, or that the question sits in the right place.",
    "",
    "Selected elements:",
    unsysCanvasCommandSelectionListing(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export function buildUnsysCanvasConceptsUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const body = [
    "List the distinct concepts in the selected marks.",
    "Keep the original marks in place. The reply is a list of concept names only.",
    "Three to seven short names, one per line. A few words each. No numbering, no commentary, no commands.",
    "",
    "Selected elements:",
    unsysCanvasCommandSelectionListing(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export function buildUnsysCanvasSimplifyUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const body = [
    "Simplify the selected marks.",
    "Rewrite them in shorter, plainer sentences a learner can follow on a first read. Keep the same meaning.",
    "If the selection is a term or idea, make the meaning plain in that rewrite. One or two short sentences is enough.",
    "The selected marks will be deleted and replaced by your simplified text.",
    "Do not lecture, list examples, or mention commands or placement.",
    "",
    "Selected elements:",
    unsysCanvasCommandSelectionListing(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

/** System text for Pretty. The layout is done in code; the model only fixes wording. */
export const UNSYS_CANVAS_PRETTY_SYSTEM_PROMPT = [
  "You proofread the wording of marks on a work canvas. The shapes, arrows and layout are tidied elsewhere.",
  "You only fix typos, spacing, capitalisation and punctuation inside marks that already exist, and you write mathematics as LaTeX: $...$ inline and $$...$$ on its own line.",
  "Keep the same meaning, the same language and about the same length. Never add, remove, merge or invent marks, titles, labels or placeholder text.",
  "If a mark is already fine, or you cannot tell what it should say, leave it out of your reply.",
  'Reply as JSON only: {"marks":[{"id":"<id of the mark>","text":"<corrected text>"}]}. Use {"marks":[]} when nothing needs fixing.',
].join(" ");

export function buildUnsysCanvasPrettyUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const texts = live.filter((el) => el.type === "text" && String(el.originalText || el.text || "").trim());
  const body = [
    "Tidy the wording of the selected marks.",
    "Only the text marks below can be corrected. Reply with the id and corrected text of each mark that needs it.",
    "Do not add marks, titles, labels or notes. Do not change meaning. Leave a mark out of the reply when it is fine.",
    "",
    "Selected marks:",
    unsysCanvasCommandSelectionListing(live),
    "",
    texts.length ? `Text marks that may be corrected: ${texts.length}.` : "There is no text to correct. Reply {\"marks\":[]}.",
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export function buildUnsysCanvasClearOverlapsUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const body = [
    "The selected marks overlap and a local layout could not separate them.",
    "Return new positions only so the boxes no longer touch. Keep each mark's text and type.",
    "Do not rephrase. Do not add or remove marks.",
    "Return JSON only:",
    '{"elements":[{"id":"<id>","x":0,"y":0}]}',
    "",
    "Selected elements:",
    unsysCanvasCommandSelectionListing(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export function buildUnsysCanvasConnectUserMessage(input: {
  selectedElements?: readonly UnsysCanvasElement[] | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const live = (input.selectedElements ?? []).filter((el) => el && !el.isDeleted);
  const body = [
    "These two marks were dropped onto each other. How do they relate?",
    "Write one or two short sentences. Leave both marks in place. Put the relation in \"text\".",
    "Do not mention commands, arrows, or placement.",
    "",
    "The two marks:",
    unsysCanvasCommandSelectionListing(live),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace);
}

export function buildUnsysCanvasCommandUserMessage(input: {
  kind?: UnsysCanvasAskKind | "compress" | null;
  prompt?: string | null;
  selectedElements?: readonly UnsysCanvasElement[] | null;
  scene?: UnsysCanvasScene | null;
  workspace?: PromptWorkspaceContextInput | PromptWorkspaceContext | null;
}): string {
  const kind = input.kind === "compress" ? "selective-compress" : input.kind;
  if (kind === "selective-compress") {
    return buildUnsysCanvasSelectiveCompressUserMessage(input);
  }
  if (kind === "refactor") return buildUnsysCanvasRefactorUserMessage(input);
  if (kind === "suggest-insight") return buildUnsysCanvasSuggestInsightUserMessage(input);
  if (kind === "declutter" || kind === "clear-overlaps") return buildUnsysCanvasClearOverlapsUserMessage(input);
  if (kind === "draw") return buildUnsysCanvasDrawUserMessage(input);
  if (kind === "simplify") return buildUnsysCanvasSimplifyUserMessage(input);
  if (kind === "pretty") return buildUnsysCanvasPrettyUserMessage(input);
  if (kind === "concepts") return buildUnsysCanvasConceptsUserMessage(input);
  if (kind === "check") return buildUnsysCanvasCheckUserMessage(input);
  if (kind === "connect") return buildUnsysCanvasConnectUserMessage(input);
  return buildUnsysCanvasAskUserMessage({
    prompt: String(input.prompt || ""),
    selectedElements: input.selectedElements,
    workspace: input.workspace,
  });
}
