/**
 * Safe client-side math for Probe Deck. Recursive-descent evaluator.
 * No `eval`, no `Function`, no timers in the expression itself.
 */

export type UnsysCanvasProbeSlider = {
  name: string;
  min: number;
  max: number;
  step: number;
  value: number;
};

export type UnsysCanvasProbeKind = "value" | "curve" | "sequence";

export type UnsysCanvasProbeSpec = {
  kind: UnsysCanvasProbeKind;
  label: string;
  expression: string;
  sliders: UnsysCanvasProbeSlider[];
};

export type UnsysCanvasProbeEvalOk = {
  ok: true;
  value: number;
};

export type UnsysCanvasProbeEvalErr = {
  ok: false;
  error: string;
};

export type UnsysCanvasProbeEvalResult = UnsysCanvasProbeEvalOk | UnsysCanvasProbeEvalErr;

export type UnsysCanvasProbeSample = {
  x: number;
  y: number | null;
};

const MAX_EXPR = 240;
const MAX_SUM = 8_000;
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
};

const FN1: Record<string, (n: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  log: Math.log10,
  log10: Math.log10,
  ln: Math.log,
  exp: Math.exp,
  sqrt: Math.sqrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
};

const FN2: Record<string, (a: number, b: number) => number> = {
  min: Math.min,
  max: Math.max,
  hypot: Math.hypot,
  atan2: Math.atan2,
  pow: Math.pow,
  mod: (a, b) => a % b,
};

type Token =
  | { kind: "num"; value: number }
  | { kind: "id"; value: string }
  | { kind: "op"; value: string };

function tokenize(source: string): Token[] | { error: string } {
  const text = source.replace(/\s+/g, "");
  if (!text) return { error: "Empty expression." };
  if (text.length > MAX_EXPR) return { error: "Expression is too long." };
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      let j = i;
      let dots = 0;
      while (j < text.length && ((text[j]! >= "0" && text[j]! <= "9") || text[j] === ".")) {
        if (text[j] === ".") dots += 1;
        j += 1;
      }
      if (dots > 1) return { error: "Bad number." };
      const n = Number(text.slice(i, j));
      if (!Number.isFinite(n)) return { error: "Bad number." };
      tokens.push({ kind: "num", value: n });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < text.length && /[A-Za-z0-9_]/.test(text[j]!)) j += 1;
      tokens.push({ kind: "id", value: text.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ("+-*/^(),".includes(ch)) {
      tokens.push({ kind: "op", value: ch });
      i += 1;
      continue;
    }
    return { error: `Unsupported character: ${ch}` };
  }
  return tokens;
}

class Parser {
  tokens: Token[];
  i = 0;
  error: string | null = null;
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }
  peek(): Token | null {
    return this.tokens[this.i] ?? null;
  }
  take(): Token | null {
    const tok = this.peek();
    if (tok) this.i += 1;
    return tok;
  }
  fail(message: string): number {
    this.error = this.error ?? message;
    return NaN;
  }
  parse(env: Record<string, number>, depth = 0): number {
    if (depth > 48) return this.fail("Expression is too nested.");
    const value = this.expr(env, depth);
    if (this.peek()) return this.fail("Unexpected extra tokens.");
    return value;
  }
  expr(env: Record<string, number>, depth: number): number {
    let value = this.term(env, depth);
    while (this.peek()?.kind === "op") {
      const op = (this.peek() as { value: string }).value;
      if (op !== "+" && op !== "-") break;
      this.take();
      const right = this.term(env, depth);
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }
  term(env: Record<string, number>, depth: number): number {
    let value = this.power(env, depth);
    while (
      this.peek()?.kind === "op" &&
      ((this.peek() as { value: string }).value === "*" || (this.peek() as { value: string }).value === "/")
    ) {
      const op = this.take() as { value: string };
      const right = this.power(env, depth);
      value = op.value === "*" ? value * right : value / right;
    }
    return value;
  }
  power(env: Record<string, number>, depth: number): number {
    const value = this.unary(env, depth);
    if (this.peek()?.kind === "op" && (this.peek() as { value: string }).value === "^") {
      this.take();
      const exp = this.power(env, depth);
      return value ** exp;
    }
    return value;
  }
  unary(env: Record<string, number>, depth: number): number {
    if (this.peek()?.kind === "op" && (this.peek() as { value: string }).value === "+") {
      this.take();
      return this.unary(env, depth);
    }
    if (this.peek()?.kind === "op" && (this.peek() as { value: string }).value === "-") {
      this.take();
      return -this.unary(env, depth);
    }
    return this.primary(env, depth);
  }
  args(env: Record<string, number>, depth: number): number[] {
    const out: number[] = [];
    if (this.peek()?.kind === "op" && (this.peek() as { value: string }).value === ")") return out;
    out.push(this.expr(env, depth + 1));
    while (this.peek()?.kind === "op" && (this.peek() as { value: string }).value === ",") {
      this.take();
      out.push(this.expr(env, depth + 1));
    }
    return out;
  }
  primary(env: Record<string, number>, depth: number): number {
    const tok = this.take();
    if (!tok) return this.fail("Unexpected end of expression.");
    if (tok.kind === "num") return tok.value;
    if (tok.kind === "id") {
      const next = this.peek();
      if (next?.kind === "op" && next.value === "(") {
        this.take();
        if (tok.value === "sum" || tok.value === "product") {
          return this.reduceRange(tok.value, env, depth);
        }
        const args = this.args(env, depth);
        if (!(this.peek()?.kind === "op" && (this.peek() as { value: string }).value === ")")) {
          return this.fail("Missing ).");
        }
        this.take();
        if (args.length === 1 && FN1[tok.value]) return FN1[tok.value]!(args[0]!);
        if (args.length === 2 && FN2[tok.value]) return FN2[tok.value]!(args[0]!, args[1]!);
        return this.fail(`Unknown function: ${tok.value}`);
      }
      if (tok.value in env) return env[tok.value]!;
      if (tok.value in CONSTANTS) return CONSTANTS[tok.value]!;
      return this.fail(`Unknown name: ${tok.value}`);
    }
    if (tok.kind === "op" && tok.value === "(") {
      const inner = this.expr(env, depth + 1);
      if (!(this.peek()?.kind === "op" && (this.peek() as { value: string }).value === ")")) {
        return this.fail("Missing ).");
      }
      this.take();
      return inner;
    }
    return this.fail("Unexpected token.");
  }
  reduceRange(kind: "sum" | "product", env: Record<string, number>, depth: number): number {
    const bodyTokStart = this.i;
    let depthParens = 1;
    let commas = 0;
    const commaAt: number[] = [];
    while (this.i < this.tokens.length) {
      const tok = this.tokens[this.i]!;
      if (tok.kind === "op" && tok.value === "(") depthParens += 1;
      if (tok.kind === "op" && tok.value === ")") {
        depthParens -= 1;
        if (depthParens === 0) break;
      }
      if (tok.kind === "op" && tok.value === "," && depthParens === 1) {
        commas += 1;
        commaAt.push(this.i);
      }
      this.i += 1;
    }
    if (depthParens !== 0 || commaAt.length !== 3) {
      this.i = this.tokens.length;
      return this.fail("sum/product needs expr, index, start, end.");
    }
    const close = this.i;
    const indexTok = this.tokens[commaAt[0]! + 1];
    if (indexTok?.kind !== "id" || !IDENT.test(indexTok.value)) {
      return this.fail("sum/product index must be a name.");
    }
    const startParser = new Parser(this.tokens.slice(commaAt[1]! + 1, commaAt[2]));
    const endParser = new Parser(this.tokens.slice(commaAt[2]! + 1, close));
    const start = startParser.expr(env, depth + 1);
    const end = endParser.expr(env, depth + 1);
    if (startParser.error) return this.fail(startParser.error);
    if (endParser.error) return this.fail(endParser.error);
    const a = Math.trunc(start);
    const b = Math.trunc(end);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return this.fail("sum/product bounds are not finite.");
    if (Math.abs(b - a) + 1 > MAX_SUM) return this.fail("sum/product range is too large.");
    const bodyTokens = this.tokens.slice(bodyTokStart, commaAt[0]);
    const index = indexTok.value;
    let acc = kind === "sum" ? 0 : 1;
    const step = a <= b ? 1 : -1;
    for (let k = a; step > 0 ? k <= b : k >= b; k += step) {
      const bodyParser = new Parser(bodyTokens);
      const term = bodyParser.expr({ ...env, [index]: k }, depth + 1);
      if (bodyParser.error) return this.fail(bodyParser.error);
      acc = kind === "sum" ? acc + term : acc * term;
    }
    this.i = close + 1;
    return acc;
  }
}

export function unsysCanvasEvalProbeExpression(
  expression: string,
  params: Record<string, number> = {},
): UnsysCanvasProbeEvalResult {
  const tokens = tokenize(expression);
  if ("error" in tokens) return { ok: false, error: tokens.error };
  const env: Record<string, number> = {};
  for (const [key, value] of Object.entries(params)) {
    const name = key.trim().toLowerCase();
    if (!IDENT.test(name)) continue;
    const n = Number(value);
    if (Number.isFinite(n)) env[name] = n;
  }
  const parser = new Parser(tokens);
  const value = parser.parse(env);
  if (parser.error) return { ok: false, error: parser.error };
  if (!Number.isFinite(value)) return { ok: false, error: "Result is not a finite number." };
  return { ok: true, value };
}

const FREE_SKIP = new Set([...Object.keys(CONSTANTS), ...Object.keys(FN1), ...Object.keys(FN2), "sum", "product"]);

export function unsysCanvasProbeFreeNames(expression: string): string[] {
  const tokens = tokenize(expression);
  if ("error" in tokens) return [];
  const names: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i]!;
    if (tok.kind !== "id") continue;
    if (FREE_SKIP.has(tok.value)) continue;
    const next = tokens[i + 1];
    if (next?.kind === "op" && next.value === "(") continue;
    if (!names.includes(tok.value)) names.push(tok.value);
  }
  return names;
}

export function unsysCanvasProbeDefaultSlider(name: string): UnsysCanvasProbeSlider {
  const n = name.toLowerCase();
  if (n === "n" || n === "k" || n === "m") {
    return { name: n, min: 1, max: 80, step: 1, value: 10 };
  }
  if (n === "x" || n === "t") {
    return { name: n, min: -6, max: 6, step: 0.1, value: 1 };
  }
  return { name: n, min: -5, max: 5, step: 0.1, value: 1 };
}

export function unsysCanvasSampleProbeCurve(
  expression: string,
  params: Record<string, number>,
  domain: { min: number; max: number; steps?: number; name?: string } = { min: -6, max: 6, steps: 80 },
): UnsysCanvasProbeSample[] {
  const steps = Math.max(8, Math.min(240, Math.floor(domain.steps ?? 80)));
  const span = domain.max - domain.min;
  const out: UnsysCanvasProbeSample[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = domain.min + (span * i) / steps;
    const axis = String(domain.name || "x")
      .trim()
      .toLowerCase() || "x";
    const result = unsysCanvasEvalProbeExpression(expression, { ...params, [axis]: x });
    out.push({
      x,
      y: result.ok && Number.isFinite(result.value) ? result.value : null,
    });
  }
  return out;
}

function looksLikeRawExpression(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > MAX_EXPR) return false;
  if (/\s/.test(t) && !/^[A-Za-z0-9_+\-*/^().,\s]+$/.test(t)) return false;
  return /^[A-Za-z0-9_+\-*/^().,\s]+$/.test(t) && /[\dA-Za-z]/.test(t);
}

/**
 * Local, conservative translation of a hunch into a runnable spec.
 * Natural-language leftovers return null so the host can ask the model.
 */
export function unsysCanvasTranslateProbePrompt(prompt: string): UnsysCanvasProbeSpec | null {
  const text = String(prompt || "").trim();
  if (!text) return null;
  const lower = text.toLowerCase();
  if (/harmonic/.test(lower) && /series|sum|partial/.test(lower)) {
    return {
      kind: "sequence",
      label: "Harmonic partial sum",
      expression: "sum(1/k,k,1,n)",
      sliders: [unsysCanvasProbeDefaultSlider("n")],
    };
  }
  if (/plot/.test(lower) || /curve/.test(lower) || /graph/.test(lower)) {
    const stripped = text.replace(/^(plot|graph|curve)\s+/i, "").replace(/\band\b/gi, ",");
    const cleaned = stripped.split(",")[0]?.trim() || "";
    if (looksLikeRawExpression(cleaned) && unsysCanvasEvalProbeExpression(cleaned, { x: 1 }).ok) {
      const names = unsysCanvasProbeFreeNames(cleaned).filter((name) => name !== "x");
      return {
        kind: "curve",
        label: cleaned,
        expression: cleaned,
        sliders: [
          { name: "x", min: -6, max: 6, step: 0.1, value: 1 },
          ...names.map(unsysCanvasProbeDefaultSlider),
        ],
      };
    }
  }
  if (looksLikeRawExpression(text)) {
    const expr = text.replace(/\s+/g, "");
    const trial = unsysCanvasEvalProbeExpression(expr, { x: 1, n: 4, t: 1, a: 1, b: 1 });
    if (!trial.ok) return null;
    const names = unsysCanvasProbeFreeNames(expr);
    const kind: UnsysCanvasProbeKind = names.includes("x")
      ? "curve"
      : names.includes("n")
        ? "sequence"
        : "value";
    return {
      kind,
      label: expr,
      expression: expr,
      sliders: names.length ? names.map(unsysCanvasProbeDefaultSlider) : [],
    };
  }
  return null;
}

function clipLabel(value: string): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= 48) return clean;
  return `${clean.slice(0, 47).trimEnd()}…`;
}

function sliderOf(raw: unknown): UnsysCanvasProbeSlider | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  const name = String(rec.name || rec.id || "").trim().toLowerCase();
  if (!IDENT.test(name) || FREE_SKIP.has(name)) return null;
  const min = Number(rec.min);
  const max = Number(rec.max);
  const step = Number(rec.step);
  const value = Number(rec.value ?? rec.default);
  const lo = Number.isFinite(min) ? min : -5;
  const hi = Number.isFinite(max) && max > lo ? max : lo + 10;
  const st = Number.isFinite(step) && step > 0 ? step : (hi - lo) / 20;
  const val = Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : (lo + hi) / 2;
  return { name, min: lo, max: hi, step: st, value: val };
}

/** Parse a model (or local) probe-translate reply into a safe spec. */
export function parseUnsysCanvasProbeSpec(raw: string | null | undefined): UnsysCanvasProbeSpec | null {
  const text = String(raw || "").trim();
  if (!text) return null;
  const local = unsysCanvasTranslateProbePrompt(text);
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        json = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        json = null;
      }
    }
  }
  if (!json || typeof json !== "object") return local;
  const expression = String(json.expression || json.expr || json.formula || "").trim();
  if (!expression) return local;
  const trial = unsysCanvasEvalProbeExpression(expression, { x: 1, n: 4, t: 1, a: 1, b: 1, k: 2 });
  if (!trial.ok && !unsysCanvasProbeFreeNames(expression).length) return local;
  const kindRaw = String(json.kind || json.type || "").toLowerCase();
  const names = unsysCanvasProbeFreeNames(expression);
  const kind: UnsysCanvasProbeKind =
    kindRaw === "curve" || kindRaw === "sequence" || kindRaw === "value"
      ? kindRaw
      : names.includes("x")
        ? "curve"
        : names.includes("n")
          ? "sequence"
          : "value";
  const slidersRaw = Array.isArray(json.sliders) ? json.sliders : [];
  const sliders = slidersRaw.map(sliderOf).filter((item): item is UnsysCanvasProbeSlider => Boolean(item));
  for (const name of names) {
    if (!sliders.some((item) => item.name === name)) sliders.push(unsysCanvasProbeDefaultSlider(name));
  }
  return {
    kind,
    label: clipLabel(String(json.label || expression)),
    expression,
    sliders,
  };
}

export function unsysCanvasProbeParams(sliders: readonly UnsysCanvasProbeSlider[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const slider of sliders) out[slider.name] = slider.value;
  return out;
}

export function unsysCanvasFormatProbeValue(value: number): string {
  if (!Number.isFinite(value)) return "n/a";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1e6 || abs < 1e-4)) return value.toExponential(4);
  const rounded = Math.round(value * 1e6) / 1e6;
  return String(rounded);
}
