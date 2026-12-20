/**
 * Safe client-side numeric evaluator and a quick f(x) polyline plotter.
 * No eval, no Function constructor.
 */

export type UnsysCanvasMathOk = { ok: true; value: number; expression: string };
export type UnsysCanvasMathErr = { ok: false; error: string; expression: string };
export type UnsysCanvasMathResult = UnsysCanvasMathOk | UnsysCanvasMathErr;

export type UnsysCanvasPlotResult =
  | { ok: true; expression: string; points: { x: number; y: number }[]; svg: string; ymin: number; ymax: number }
  | UnsysCanvasMathErr;

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const FUNCTIONS: Record<string, (args: number[]) => number> = {
  abs: ([x]) => Math.abs(x ?? NaN),
  sin: ([x]) => Math.sin(x ?? NaN),
  cos: ([x]) => Math.cos(x ?? NaN),
  tan: ([x]) => Math.tan(x ?? NaN),
  asin: ([x]) => Math.asin(x ?? NaN),
  acos: ([x]) => Math.acos(x ?? NaN),
  atan: ([x]) => Math.atan(x ?? NaN),
  atan2: ([y, x]) => Math.atan2(y ?? NaN, x ?? NaN),
  sinh: ([x]) => Math.sinh(x ?? NaN),
  cosh: ([x]) => Math.cosh(x ?? NaN),
  tanh: ([x]) => Math.tanh(x ?? NaN),
  log: ([x]) => Math.log10(x ?? NaN),
  log10: ([x]) => Math.log10(x ?? NaN),
  ln: ([x]) => Math.log(x ?? NaN),
  log2: ([x]) => Math.log2(x ?? NaN),
  sqrt: ([x]) => Math.sqrt(x ?? NaN),
  cbrt: ([x]) => Math.cbrt(x ?? NaN),
  exp: ([x]) => Math.exp(x ?? NaN),
  floor: ([x]) => Math.floor(x ?? NaN),
  ceil: ([x]) => Math.ceil(x ?? NaN),
  round: ([x]) => Math.round(x ?? NaN),
  min: (args) => Math.min(...args),
  max: (args) => Math.max(...args),
  pow: ([a, b]) => (a ?? NaN) ** (b ?? NaN),
  hypot: (args) => Math.hypot(...args),
  sign: ([x]) => Math.sign(x ?? NaN),
};

type Tok =
  | { kind: "num"; value: number }
  | { kind: "id"; value: string }
  | { kind: "op"; value: string }
  | { kind: "lp" }
  | { kind: "rp" }
  | { kind: "comma" };

function tokenize(source: string): Tok[] {
  const s = source.replace(/\s+/g, "");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (ch === "(") {
      out.push({ kind: "lp" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      out.push({ kind: "rp" });
      i += 1;
      continue;
    }
    if (ch === ",") {
      out.push({ kind: "comma" });
      i += 1;
      continue;
    }
    if (s.startsWith("..", i)) {
      out.push({ kind: "op", value: ".." });
      i += 2;
      continue;
    }
    if ("+-*/^%=".includes(ch) || (ch === "." && !/\d/.test(s[i + 1] || ""))) {
      out.push({ kind: "op", value: ch });
      i += 1;
      continue;
    }
    if (ch === "." || /\d/.test(ch)) {
      const m = /^(\d+\.\d+|\.\d+|\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
      if (!m) throw new Error("bad number");
      out.push({ kind: "num", value: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_π]/.test(ch)) {
      const m = /^[A-Za-z_π][A-Za-z0-9_π]*/.exec(s.slice(i));
      out.push({ kind: "id", value: m![0]!.toLowerCase() });
      i += m![0]!.length;
      continue;
    }
    throw new Error(`unexpected "${ch}"`);
  }
  return out;
}

class Parser {
  i = 0;
  toks: Tok[];
  env: Record<string, number>;
  constructor(toks: Tok[], env: Record<string, number>) {
    this.toks = toks;
    this.env = env;
  }
  peek(): Tok | undefined {
    return this.toks[this.i];
  }
  take(): Tok {
    const tok = this.toks[this.i++];
    if (!tok) throw new Error("unexpected end");
    return tok;
  }
  parse(): number {
    const value = this.expr();
    if (this.peek()) throw new Error("trailing input");
    return value;
  }
  expr(): number {
    let left = this.term();
    while (this.peek()?.kind === "op") {
      const op = (this.peek() as { value: string }).value;
      if (op === "=") throw new Error("unexpected =");
      if (op !== "+" && op !== "-") break;
      this.take();
      const right = this.term();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }
  term(): number {
    let left = this.unary();
    while (
      this.peek()?.kind === "op" &&
      ["*", "/", "%"].includes((this.peek() as { value: string }).value)
    ) {
      const op = (this.take() as { value: string }).value;
      const right = this.unary();
      if (op === "*") left *= right;
      else if (op === "/") left /= right;
      else left %= right;
    }
    return left;
  }
  unary(): number {
    if (this.peek()?.kind === "op" && ((this.peek() as { value: string }).value === "+" || (this.peek() as { value: string }).value === "-")) {
      const op = (this.take() as { value: string }).value;
      const value = this.unary();
      return op === "-" ? -value : value;
    }
    return this.power();
  }
  power(): number {
    const base = this.atom();
    if (this.peek()?.kind === "op" && (this.peek() as { value: string }).value === "^") {
      this.take();
      return base ** this.unary();
    }
    return base;
  }
  atom(): number {
    const tok = this.peek();
    if (!tok) throw new Error("unexpected end");
    if (tok.kind === "num") {
      this.take();
      return tok.value;
    }
    if (tok.kind === "lp") {
      this.take();
      const value = this.expr();
      if (this.peek()?.kind !== "rp") throw new Error("missing )");
      this.take();
      return value;
    }
    if (tok.kind === "id") {
      this.take();
      const name = tok.value;
      if (name === "sum") return this.sumCall();
      if (this.peek()?.kind === "lp") {
        this.take();
        const args: number[] = [];
        if (this.peek()?.kind !== "rp") {
          args.push(this.expr());
          while (this.peek()?.kind === "comma") {
            this.take();
            args.push(this.expr());
          }
        }
        if (this.peek()?.kind !== "rp") throw new Error("missing )");
        this.take();
        const fn = FUNCTIONS[name];
        if (!fn) throw new Error(`unknown function ${name}`);
        const value = fn(args);
        if (!Number.isFinite(value)) throw new Error("not finite");
        return value;
      }
      if (name in this.env) return this.env[name]!;
      if (name in CONSTANTS) return CONSTANTS[name]!;
      throw new Error(`unknown ${name}`);
    }
    throw new Error("expected value");
  }
  sumCall(): number {
    if (this.peek()?.kind !== "lp") throw new Error("sum(");
    this.take();
    const start = this.i;
    let depth = 1;
    let comma = -1;
    while (this.i < this.toks.length && depth > 0) {
      const tok = this.toks[this.i++]!;
      if (tok.kind === "lp") depth += 1;
      else if (tok.kind === "rp") depth -= 1;
      else if (tok.kind === "comma" && depth === 1 && comma < 0) comma = this.i - 1;
    }
    if (depth !== 0 || comma < 0) throw new Error("sum(expr, n=a..b)");
    const bodyToks = this.toks.slice(start, comma);
    const rangeToks = this.toks.slice(comma + 1, this.i - 1);
    const range = rangeToks.map((tok) => {
      if (tok.kind === "id") return tok.value;
      if (tok.kind === "num") return String(tok.value);
      if (tok.kind === "op") return tok.value;
      return "";
    }).join("");
    const match = /^([a-zA-Z_])=([+-]?\d+)\.\.([+-]?\d+)$/.exec(range);
    if (!match) throw new Error(`sum range must look like n=1..100 (got ${JSON.stringify(range)})`);
    const ident = match[1]!;
    const from = Number(match[2]);
    const to = Number(match[3]);
    if (!Number.isInteger(from) || !Number.isInteger(to)) throw new Error("integer range");
    const steps = Math.abs(to - from) + 1;
    if (steps > 100_000) throw new Error("sum range too large");
    const step = to >= from ? 1 : -1;
    let total = 0;
    for (let n = from; step > 0 ? n <= to : n >= to; n += step) {
      const inner = new Parser(bodyToks, { ...this.env, [ident]: n });
      total += inner.parse();
    }
    return total;
  }
}

export function evaluateUnsysCanvasMath(
  expression: string,
  env: Record<string, number> = {},
): UnsysCanvasMathResult {
  const expressionText = String(expression || "").trim();
  if (!expressionText) return { ok: false, error: "empty", expression: expressionText };
  try {
    const toks = tokenize(expressionText);
    const value = new Parser(toks, env).parse();
    if (!Number.isFinite(value)) return { ok: false, error: "not finite", expression: expressionText };
    return { ok: true, value, expression: expressionText };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "could not evaluate",
      expression: expressionText,
    };
  }
}

export function plotUnsysCanvasFn(
  expression: string,
  options?: { xmin?: number; xmax?: number; samples?: number; width?: number; height?: number },
): UnsysCanvasPlotResult {
  const xmin = options?.xmin ?? -6;
  const xmax = options?.xmax ?? 6;
  const samples = Math.min(240, Math.max(16, options?.samples ?? 80));
  const width = options?.width ?? 240;
  const height = options?.height ?? 140;
  const points: { x: number; y: number }[] = [];
  let ymin = Infinity;
  let ymax = -Infinity;
  for (let i = 0; i <= samples; i += 1) {
    const x = xmin + ((xmax - xmin) * i) / samples;
    const result = evaluateUnsysCanvasMath(expression, { x });
    if (!result.ok || !Number.isFinite(result.value)) continue;
    points.push({ x, y: result.value });
    ymin = Math.min(ymin, result.value);
    ymax = Math.max(ymax, result.value);
  }
  if (points.length < 2) {
    return { ok: false, error: "need a finite f(x)", expression };
  }
  if (ymin === ymax) {
    ymin -= 1;
    ymax += 1;
  }
  const pad = 8;
  const sx = (x: number) => pad + ((x - xmin) / (xmax - xmin)) * (width - pad * 2);
  const sy = (y: number) => height - pad - ((y - ymin) / (ymax - ymin)) * (height - pad * 2);
  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
    .join(" ");
  const axisY = sy(0);
  const axisX = sx(0);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#0b1220" rx="8"/><line x1="${pad}" y1="${axisY}" x2="${width - pad}" y2="${axisY}" stroke="#64748b" stroke-width="1"/><line x1="${axisX}" y1="${pad}" x2="${axisX}" y2="${height - pad}" stroke="#64748b" stroke-width="1"/><path d="${d}" fill="none" stroke="#38bdf8" stroke-width="2"/></svg>`;
  return { ok: true, expression, points, svg, ymin, ymax };
}

export function unsysCanvasPlotPolyline(
  plot: Extract<UnsysCanvasPlotResult, { ok: true }>,
  origin: { x: number; y: number },
  size?: { width?: number; height?: number },
): { x: number; y: number; points: number[][] } {
  const width = size?.width ?? 240;
  const height = size?.height ?? 140;
  const xs = plot.points.map((p) => p.x);
  const ys = plot.points.map((p) => p.y);
  const xmin = Math.min(...xs);
  const xmax = Math.max(...xs);
  const ymin = plot.ymin;
  const ymax = plot.ymax;
  const points = plot.points.map((p) => [
    ((p.x - xmin) / Math.max(1e-9, xmax - xmin)) * width,
    height - ((p.y - ymin) / Math.max(1e-9, ymax - ymin)) * height,
  ]);
  return { x: origin.x, y: origin.y, points };
}
