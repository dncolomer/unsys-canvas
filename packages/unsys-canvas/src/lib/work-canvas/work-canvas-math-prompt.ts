/**
 * Turn a plain-language math request into a safe evaluator expression.
 * Direct syntax skips the model. Natural language uses runModel.
 */
import { evaluateUnsysCanvasMath, plotUnsysCanvasFn } from "@/lib/work-canvas/work-canvas-math";

export const UNSYS_CANVAS_MATH_TRANSLATE_ID = "math-translate";

export const UNSYS_CANVAS_MATH_TRANSLATE_SYSTEM = [
  "Translate the thinker's request into one expression for a safe numeric evaluator.",
  "Allowed: + - * / ^ %, parentheses, pi e tau, sin cos tan asin acos atan atan2 sinh cosh tanh,",
  "log log10 ln log2 sqrt cbrt exp abs floor ceil round min max pow hypot sign,",
  "and sum(body, n=a..b) with integer bounds. Use x for a plot of f(x).",
  'Reply as JSON only: {"expression":"..."} with no fences, no prose, no units.',
].join(" ");

const ENGLISH_HINT =
  /\b(sum of|up to|down to|plot|please|the |and then|equals|from .+ to |until)\b/i;

export function looksLikeUnsysCanvasMathSource(text: string | null | undefined): boolean {
  const t = String(text || "").trim();
  if (!t) return false;
  if (ENGLISH_HINT.test(t) && !/sum\s*\(/i.test(t)) return false;
  if (evaluateUnsysCanvasMath(t).ok) return true;
  if (plotUnsysCanvasFn(t).ok) return true;
  if (/^sum\s*\(/i.test(t)) return true;
  return false;
}

export function extractUnsysCanvasMathExpression(raw: string | null | undefined): string | null {
  const text = String(raw || "").trim();
  if (!text) return null;
  const unfenced = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    const parsed = JSON.parse(unfenced) as { expression?: unknown; text?: unknown };
    const fromJson = String(parsed.expression ?? parsed.text ?? "").trim();
    if (fromJson) return fromJson;
  } catch {
    /* not json */
  }
  const quoted = /"expression"\s*:\s*"((?:\\.|[^"\\])*)"/.exec(text);
  if (quoted?.[1]) return quoted[1].replace(/\\n/g, " ").replace(/\\"/g, '"').trim();
  for (const line of unfenced.split("\n")) {
    const candidate = line.replace(/^[-*>\s]+/, "").trim();
    if (looksLikeUnsysCanvasMathSource(candidate)) return candidate;
  }
  return null;
}

export function unsysCanvasMathTranslatePrompt(prompt: string): {
  messages: { role: "system" | "user"; content: string }[];
  responseFormat: "json";
  maxTokens: number;
  timeoutMs: number;
} {
  return {
    messages: [
      { role: "system", content: UNSYS_CANVAS_MATH_TRANSLATE_SYSTEM },
      { role: "user", content: String(prompt || "").trim() },
    ],
    responseFormat: "json",
    maxTokens: 120,
    timeoutMs: 20_000,
  };
}

/** Method form so host `runModel` stays assignable without importing the command-model cycle. */
export type UnsysCanvasMathRunModel = {
  (request: {
    commandId: string;
    messages: { role: "system" | "user"; content: string }[];
    responseFormat: "json";
    maxTokens: number;
    timeoutMs: number;
    context: { selectedElements: unknown[]; prompt: string };
  }): Promise<{ text: string }>;
};

export async function resolveUnsysCanvasMathPrompt(input: {
  text: string;
  runModel?: UnsysCanvasMathRunModel | null;
}): Promise<{ expression: string; viaModel: boolean; error?: string }> {
  const text = String(input.text || "").trim();
  if (!text) return { expression: "", viaModel: false, error: "empty" };
  if (looksLikeUnsysCanvasMathSource(text)) {
    return { expression: text, viaModel: false };
  }
  if (!input.runModel) {
    return { expression: text, viaModel: false, error: "Need a model for plain language" };
  }
  const context = { selectedElements: [] as unknown[], prompt: text };
  const built = unsysCanvasMathTranslatePrompt(text);
  const result = await input.runModel({
    commandId: UNSYS_CANVAS_MATH_TRANSLATE_ID,
    messages: built.messages,
    responseFormat: built.responseFormat,
    maxTokens: built.maxTokens,
    timeoutMs: built.timeoutMs,
    context,
  });
  const expression = extractUnsysCanvasMathExpression(result.text);
  if (!expression) {
    return { expression: text, viaModel: true, error: "No expression in the reply" };
  }
  return { expression, viaModel: true };
}
