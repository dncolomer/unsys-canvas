/**
 * Hidden-model prompts for thinking-mode commands. Catalog chrome never lists these.
 */
type ThinkingContext = {
  selectedElements?: readonly { text?: string | null }[] | null;
  prompt?: string | null;
};

const SHORT_JSON = "Reply as JSON only. No markdown fences. No essays.";

export const UNSYS_CANVAS_THINKING_MODEL_COMMAND_IDS = [
  "frontier-project",
  "probe-translate",
  "probe-consequence",
  "surprise-margin",
] as const;

export type UnsysCanvasThinkingModelCommandId =
  (typeof UNSYS_CANVAS_THINKING_MODEL_COMMAND_IDS)[number];

function selectedText(context: ThinkingContext): string {
  const bits = (context.selectedElements ?? [])
    .map((el) => String(el.text || "").trim())
    .filter(Boolean);
  return bits.join("\n") || "(no selection text)";
}

function frontierUser(context: ThinkingContext): string {
  const prompt = String(context.prompt || "").trim();
  return [
    "You live at the frontier of this board. Never audit the past.",
    "Compressed prior (older wake, already known):",
    prompt || "(empty prior)",
    "",
    "Hot frontier (full fidelity):",
    selectedText(context),
    "",
    "Project 1 or 2 ultra-short next-step surprise vectors just ahead of this frontier.",
    "Each is one of: a limiting case, a surprising consequence, or an unexpected forward bridge.",
    "Each vector is at most two short lines.",
    SHORT_JSON,
    '{"vectors":[{"text":"...","kind":"limit|consequence|bridge"}]}',
  ].join("\n");
}

function probeTranslateUser(context: ThinkingContext): string {
  const hunch = String(context.prompt || "").trim() || selectedText(context);
  return [
    "Translate this hunch into one safe, runnable math expression for a client-side evaluator.",
    "Allowed: + - * / ^ (), names, sin cos tan ln log exp sqrt abs floor ceil min max hypot, sum(expr,k,a,b), product(expr,k,a,b).",
    "No assignment, no eval, no code, no plots in words.",
    "If it is a curve, include x. If it is a partial sum, include n.",
    "Hunch:",
    hunch,
    SHORT_JSON,
    '{"kind":"value|curve|sequence","label":"short","expression":"1/x","sliders":[{"name":"x","min":-6,"max":6,"step":0.1,"value":1}]}',
  ].join("\n");
}

function probeConsequenceUser(context: ThinkingContext): string {
  const hunch = String(context.prompt || "").trim() || selectedText(context);
  return [
    "If this hunch holds, what must be true two steps ahead?",
    "Return one razor-sharp, falsifiable observation. 1 to 3 lines. Never a long essay.",
    "Hunch:",
    hunch,
    SHORT_JSON,
    '{"text":"..."}',
  ].join("\n");
}

function surpriseUser(context: ThinkingContext): string {
  const prompt = String(context.prompt || "").trim();
  return [
    "Watch only the latest frontier. Do not lecture. Do not place cards.",
    "Return at most three single-line signals:",
    "1. Next implication: what the latest step predicts next.",
    "2. Sharpest uncertainty: the symbol, claim, or leap with the highest information to poke.",
    "3. Concrete observation: one number, mini-plot, or toy case to test it.",
    "Frontier:",
    selectedText(context),
    prompt ? `Prior:\n${prompt}` : "",
    SHORT_JSON,
    '{"implication":"...","uncertainty":"...","observation":"..."}',
  ]
    .filter(Boolean)
    .join("\n");
}

export function unsysCanvasThinkingModeSystemPrompt(commandId: string): string {
  return [
    "You sit at the live frontier of a work canvas. Be terse, concrete, and forward.",
    "Never mention commands, placement, origin, or the host product.",
    "Write mathematics as LaTeX: $...$ inline.",
    unsysCanvasThinkingModeUserBuilder(commandId) ? "" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function unsysCanvasThinkingModeUserBuilder(
  commandId: string,
): ((context: ThinkingContext) => string) | null {
  if (commandId === "frontier-project") return frontierUser;
  if (commandId === "probe-translate") return probeTranslateUser;
  if (commandId === "probe-consequence") return probeConsequenceUser;
  if (commandId === "surprise-margin") return surpriseUser;
  return null;
}

export function unsysCanvasThinkingModeMaxTokens(commandId: string): number {
  if (commandId === "probe-translate") return 220;
  if (commandId === "frontier-project") return 220;
  if (commandId === "probe-consequence") return 160;
  if (commandId === "surprise-margin") return 180;
  return 200;
}
