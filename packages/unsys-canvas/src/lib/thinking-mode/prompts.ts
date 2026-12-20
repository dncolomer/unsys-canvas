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
  "probe-observe",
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

function splitProbePrompt(raw: string): { shape: string; hunch: string } {
  const text = String(raw || "").trim();
  const match = text.match(/^shape=([a-z]+)\n([\s\S]*)$/i);
  if (!match) return { shape: "auto", hunch: text };
  return { shape: match[1]!.toLowerCase(), hunch: match[2]!.trim() };
}

function probeObserveUser(context: ThinkingContext, forcedShape?: string): string {
  const split = splitProbePrompt(String(context.prompt || ""));
  const shape = forcedShape || split.shape || "auto";
  const hunch = split.hunch || selectedText(context);
  return [
    `shape=${shape}`,
    "Hunch or question:",
    hunch || "(empty hunch; use the frontier)",
    "",
    "Frontier in scope (selected marks, or latest hot marks if nothing is selected):",
    selectedText(context),
    "",
    "Return ONE observation primitive as JSON only. Domain-agnostic: biology, humanities, history, systems, product, math.",
    "If shape=auto, pick the best primitive. Use curve ONLY for a quantitative expression with named parameters.",
    "test: {\"kind\":\"test\",\"title\":\"...\",\"ifHolds\":\"...\",\"stress\":\"...\",\"check\":\"...\"}",
    "table: {\"kind\":\"table\",\"title\":\"...\",\"columns\":[\"A\",\"B\"],\"rows\":[[\"...\",\"...\"]]}",
    "diagram: {\"kind\":\"diagram\",\"title\":\"...\",\"nodes\":[{\"id\":\"a\",\"label\":\"...\"}],\"edges\":[{\"from\":\"a\",\"to\":\"b\",\"label\":\"...\"}]}",
    "curve: {\"kind\":\"curve\",\"title\":\"...\",\"expression\":\"...\",\"independent\":\"t\",\"sliders\":[{\"name\":\"t\",\"min\":0,\"max\":10,\"step\":0.1,\"value\":1}]}",
    "2-3 short lines for test. No essays.",
    SHORT_JSON,
  ].join("\n");
}

function probeTranslateUser(context: ThinkingContext): string {
  return probeObserveUser(context, "curve");
}

function probeConsequenceUser(context: ThinkingContext): string {
  return probeObserveUser(context, "test");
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
  if (commandId === "probe-observe") return (context) => probeObserveUser(context);
  if (commandId === "probe-translate") return probeTranslateUser;
  if (commandId === "probe-consequence") return probeConsequenceUser;
  if (commandId === "surprise-margin") return surpriseUser;
  return null;
}

export function unsysCanvasThinkingModeMaxTokens(commandId: string): number {
  if (commandId === "probe-observe") return 480;
  if (commandId === "probe-translate") return 480;
  if (commandId === "frontier-project") return 220;
  if (commandId === "probe-consequence") return 280;
  if (commandId === "surprise-margin") return 180;
  return 200;
}
