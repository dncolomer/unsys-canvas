/**
 * Domain-agnostic Probe Deck observations. Four primitives: test, table,
 * diagram, curve. Curve is quantitative only, on demand.
 */
import {
  parseUnsysCanvasProbeSpec,
  unsysCanvasFormatProbeValue,
  unsysCanvasProbeParams,
  unsysCanvasTranslateProbePrompt,
  type UnsysCanvasProbeSlider,
} from "@/lib/thinking-mode/probe-math";

export const UNSYS_CANVAS_PROBE_SHAPE_IDS = [
  "auto",
  "test",
  "table",
  "diagram",
  "curve",
] as const;

export type UnsysCanvasProbeShapeId = (typeof UNSYS_CANVAS_PROBE_SHAPE_IDS)[number];

export const UNSYS_CANVAS_PROBE_SHAPE_LABEL: Record<UnsysCanvasProbeShapeId, string> = {
  auto: "Auto",
  test: "Test",
  table: "Table",
  diagram: "Diagram",
  curve: "Curve",
};

export const UNSYS_CANVAS_PROBE_PLACEHOLDER =
  "Probe a hunch, claim, or question from your frontier...";

export const UNSYS_CANVAS_PROBE_SUBMIT_LABEL = "Probe";
export const UNSYS_CANVAS_PROBE_STAMP_LABEL = "Stamp onto board";
export const UNSYS_CANVAS_PROBE_DISMISS_LABEL = "Dismiss";

export const UNSYS_CANVAS_PROBE_TEST_LABELS = {
  ifHolds: "If this holds",
  stress: "Stress case",
  check: "Quick check",
} as const;

export type UnsysCanvasProbeTestObservation = {
  kind: "test";
  title: string;
  ifHolds: string;
  stress: string;
  check: string;
};

export type UnsysCanvasProbeTableObservation = {
  kind: "table";
  title: string;
  columns: string[];
  rows: string[][];
};

export type UnsysCanvasProbeDiagramNode = {
  id: string;
  label: string;
};

export type UnsysCanvasProbeDiagramEdge = {
  from: string;
  to: string;
  label: string;
};

export type UnsysCanvasProbeDiagramObservation = {
  kind: "diagram";
  title: string;
  nodes: UnsysCanvasProbeDiagramNode[];
  edges: UnsysCanvasProbeDiagramEdge[];
};

export type UnsysCanvasProbeCurveObservation = {
  kind: "curve";
  title: string;
  expression: string;
  independent: string;
  sliders: UnsysCanvasProbeSlider[];
};

export type UnsysCanvasProbeObservation =
  | UnsysCanvasProbeTestObservation
  | UnsysCanvasProbeTableObservation
  | UnsysCanvasProbeDiagramObservation
  | UnsysCanvasProbeCurveObservation;

function clip(value: unknown, max: number): string {
  const clean = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function isShapeId(value: unknown): value is UnsysCanvasProbeShapeId {
  return (
    typeof value === "string" &&
    (UNSYS_CANVAS_PROBE_SHAPE_IDS as readonly string[]).includes(value)
  );
}

export function isUnsysCanvasProbeShapeId(value: unknown): value is UnsysCanvasProbeShapeId {
  return isShapeId(value);
}

/** Infer a shape from plain steering language ("show me a table", "plot this"). */
export function unsysCanvasProbeShapeFromPrompt(
  prompt: string | null | undefined,
): UnsysCanvasProbeShapeId | null {
  const text = String(prompt || "").toLowerCase();
  if (!text.trim()) return null;
  if (/\b(table|compare|comparison|versus|\bvs\b|sweep)\b/.test(text)) return "table";
  if (/\b(diagram|mechanism|causal|flow|relation|map the)\b/.test(text)) return "diagram";
  if (/\b(plot|curve|graph this|expression)\b/.test(text) || /^(plot|graph|curve)\b/.test(text.trim())) {
    return "curve";
  }
  if (/\b(falsif|counterexample|stress case|quick check|if this holds|test the)\b/.test(text)) {
    return "test";
  }
  return null;
}

export function resolveUnsysCanvasProbeShape(
  selected: UnsysCanvasProbeShapeId | null | undefined,
  prompt: string | null | undefined,
): UnsysCanvasProbeShapeId {
  if (selected && selected !== "auto") return selected;
  return unsysCanvasProbeShapeFromPrompt(prompt) ?? "auto";
}

function extractJson(raw: string): Record<string, unknown> | null {
  const text = String(raw || "").trim();
  if (!text) return null;
  const tryParse = (value: string): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  };
  const direct = tryParse(text);
  if (direct) return direct;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) return tryParse(text.slice(start, end + 1));
  return null;
}

function asLines(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => clip(item, 220)).filter(Boolean);
  }
  const text = String(value ?? "").trim();
  if (!text) return [];
  return text
    .split(/\n+/)
    .map((line) => clip(line, 220))
    .filter(Boolean);
}

function parseTest(json: Record<string, unknown>, fallbackTitle: string): UnsysCanvasProbeTestObservation {
  const ifHolds =
    clip(json.ifHolds ?? json.if_this_holds ?? json.holds ?? json.implication, 280) ||
    clip(json.text, 280);
  const stress = clip(json.stress ?? json.counterexample ?? json.stressCase ?? json.stress_case, 220);
  const check = clip(json.check ?? json.quickCheck ?? json.quick_check ?? json.probe, 220);
  return {
    kind: "test",
    title: clip(json.title ?? json.label, 72) || fallbackTitle || "Test",
    ifHolds: ifHolds || "The claim would have a concrete next consequence.",
    stress: stress || "Look for a case that would break it.",
    check: check || "Name one observation that would decide it.",
  };
}

function parseTable(json: Record<string, unknown>, fallbackTitle: string): UnsysCanvasProbeTableObservation {
  let columns = Array.isArray(json.columns)
    ? json.columns.map((item) => clip(item, 48)).filter(Boolean)
    : [];
  let rows: string[][] = [];
  if (Array.isArray(json.rows)) {
    rows = json.rows
      .filter((row) => Array.isArray(row) || (row && typeof row === "object"))
      .map((row) => {
        if (Array.isArray(row)) return row.map((cell) => clip(cell, 80));
        const rec = row as Record<string, unknown>;
        if (columns.length) return columns.map((col) => clip(rec[col], 80));
        return Object.values(rec).map((cell) => clip(cell, 80));
      });
  }
  if (!columns.length && rows[0]?.length) {
    columns = rows[0].map((_, i) => `C${i + 1}`);
  }
  columns = columns.slice(0, 4);
  if (!columns.length) columns = ["A", "B"];
  rows = rows
    .map((row) => {
      const next = row.slice(0, columns.length);
      while (next.length < columns.length) next.push("");
      return next;
    })
    .filter((row) => row.some((cell) => cell.trim()))
    .slice(0, 8);
  if (!rows.length) {
    rows = [columns.map(() => "…")];
  }
  return {
    kind: "table",
    title: clip(json.title ?? json.label, 72) || fallbackTitle || "Comparison",
    columns,
    rows,
  };
}

function nodeId(raw: unknown, index: number): string {
  const id = clip(raw, 24)
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return id || `n${index + 1}`;
}

function parseDiagram(
  json: Record<string, unknown>,
  fallbackTitle: string,
): UnsysCanvasProbeDiagramObservation {
  const nodesRaw = Array.isArray(json.nodes) ? json.nodes : [];
  const edgesRaw = Array.isArray(json.edges) ? json.edges : [];
  const nodes: UnsysCanvasProbeDiagramNode[] = [];
  const seen = new Set<string>();
  nodesRaw.slice(0, 8).forEach((item, index) => {
    if (typeof item === "string") {
      const id = nodeId(item, index);
      if (seen.has(id)) return;
      seen.add(id);
      nodes.push({ id, label: clip(item, 48) || id });
      return;
    }
    if (!item || typeof item !== "object") return;
    const rec = item as Record<string, unknown>;
    const id = nodeId(rec.id ?? rec.name ?? rec.label, index);
    if (seen.has(id)) return;
    seen.add(id);
    nodes.push({ id, label: clip(rec.label ?? rec.name ?? rec.id, 48) || id });
  });
  const edges: UnsysCanvasProbeDiagramEdge[] = [];
  for (const item of edgesRaw.slice(0, 12)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const from = nodeId(rec.from ?? rec.source ?? rec.a, nodes.length);
    const to = nodeId(rec.to ?? rec.target ?? rec.b, nodes.length + 1);
    if (!seen.has(from)) {
      seen.add(from);
      nodes.push({ id: from, label: clip(rec.from ?? rec.source, 48) || from });
    }
    if (!seen.has(to)) {
      seen.add(to);
      nodes.push({ id: to, label: clip(rec.to ?? rec.target, 48) || to });
    }
    edges.push({ from, to, label: clip(rec.label ?? rec.rel ?? rec.via, 40) });
    if (nodes.length >= 8) break;
  }
  if (!nodes.length) {
    nodes.push({ id: "a", label: "Start" }, { id: "b", label: "Next" });
    edges.push({ from: "a", to: "b", label: "" });
  }
  return {
    kind: "diagram",
    title: clip(json.title ?? json.label, 72) || fallbackTitle || "Mechanism",
    nodes: nodes.slice(0, 8),
    edges,
  };
}

function parseCurve(
  json: Record<string, unknown>,
  fallbackTitle: string,
): UnsysCanvasProbeCurveObservation | null {
  const spec = parseUnsysCanvasProbeSpec(JSON.stringify(json));
  if (!spec?.expression) return null;
  const independent = clip(json.independent ?? json.axis ?? spec.sliders[0]?.name, 16).toLowerCase() ||
    spec.sliders[0]?.name ||
    "t";
  const sliders = spec.sliders.length
    ? spec.sliders
    : [{ name: independent, min: -6, max: 6, step: 0.1, value: 1 }];
  if (!sliders.some((item) => item.name === independent)) {
    sliders.unshift({ name: independent, min: -6, max: 6, step: 0.1, value: 1 });
  }
  return {
    kind: "curve",
    title: clip(json.title ?? json.label ?? spec.label, 72) || fallbackTitle || spec.expression,
    expression: spec.expression,
    independent,
    sliders,
  };
}

function parseMermaidDiagram(text: string): UnsysCanvasProbeDiagramObservation | null {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line && !/^graph\b/i.test(line));
  const nodes = new Map<string, string>();
  const edges: UnsysCanvasProbeDiagramEdge[] = [];
  const edgeRe = /^([A-Za-z0-9_]+)(?:\[([^\]]+)\])?\s*(?:-->|->)\s*(?:\|([^|]+)\|)?\s*([A-Za-z0-9_]+)(?:\[([^\]]+)\])?(?::\s*(.+))?$/;
  for (const line of lines) {
    const match = line.match(edgeRe);
    if (!match) continue;
    const from = nodeId(match[1], nodes.size);
    const to = nodeId(match[4], nodes.size + 1);
    if (!nodes.has(from)) nodes.set(from, clip(match[2] || match[1], 48));
    if (!nodes.has(to)) nodes.set(to, clip(match[5] || match[4], 48));
    edges.push({ from, to, label: clip(match[3] || match[6], 40) });
  }
  if (!edges.length) return null;
  return {
    kind: "diagram",
    title: "Mechanism",
    nodes: [...nodes.entries()].slice(0, 8).map(([id, label]) => ({ id, label })),
    edges: edges.slice(0, 12),
  };
}

function fallbackTest(text: string, title: string): UnsysCanvasProbeTestObservation {
  const lines = asLines(text).slice(0, 6);
  return {
    kind: "test",
    title: title || "Test",
    ifHolds: lines[0] || clip(text, 280) || "The claim would have a concrete next consequence.",
    stress: lines[1] || "Look for a case that would break it.",
    check: lines[2] || "Name one observation that would decide it.",
  };
}

function looksQuantitative(prompt: string): boolean {
  const text = prompt.trim();
  if (!text) return false;
  if (unsysCanvasProbeShapeFromPrompt(text) === "curve") return true;
  if (/[\^*/]/.test(text) && /[\dA-Za-z]/.test(text) && text.length < 80 && !/\s{2,}/.test(text)) {
    return true;
  }
  return false;
}

/** Local curve only. Never invents math chrome for a prose hunch. */
export function unsysCanvasLocalProbeObservation(
  prompt: string,
  shape: UnsysCanvasProbeShapeId = "auto",
): UnsysCanvasProbeObservation | null {
  const steered = resolveUnsysCanvasProbeShape(shape, prompt);
  if (steered !== "curve" && steered !== "auto") return null;
  if (steered === "auto" && !looksQuantitative(prompt)) return null;
  const spec = unsysCanvasTranslateProbePrompt(prompt);
  if (!spec) return null;
  const independent = spec.sliders[0]?.name || "t";
  return {
    kind: "curve",
    title: spec.label,
    expression: spec.expression,
    independent,
    sliders: spec.sliders.length ? spec.sliders : [{ name: independent, min: -6, max: 6, step: 0.1, value: 1 }],
  };
}

export function parseUnsysCanvasProbeObservation(
  raw: string | null | undefined,
  preferred: UnsysCanvasProbeShapeId = "auto",
): UnsysCanvasProbeObservation | null {
  const text = String(raw || "").trim();
  if (!text) return null;
  const steered = resolveUnsysCanvasProbeShape(preferred, text);
  const json = extractJson(text);
  if (json) {
    const kindRaw = String(json.kind || json.type || json.shape || "").toLowerCase();
    const kind: UnsysCanvasProbeShapeId =
      kindRaw === "test" ||
      kindRaw === "table" ||
      kindRaw === "diagram" ||
      kindRaw === "curve"
        ? kindRaw
        : steered === "auto"
          ? json.expression
            ? "curve"
            : json.columns || json.rows
              ? "table"
              : json.nodes || json.edges
                ? "diagram"
                : "test"
          : steered;
    const titleHint = clip(json.title ?? json.label, 72);
    if (kind === "curve") return parseCurve(json, titleHint);
    if (kind === "table") return parseTable(json, titleHint);
    if (kind === "diagram") return parseDiagram(json, titleHint);
    return parseTest(json, titleHint);
  }
  if (steered === "diagram" || steered === "auto") {
    const mermaid = parseMermaidDiagram(text);
    if (mermaid) return mermaid;
  }
  if (steered === "curve" || looksQuantitative(text)) {
    const local = unsysCanvasLocalProbeObservation(text, "curve");
    if (local) return local;
  }
  return fallbackTest(text, steered === "test" ? "Test" : "Observation");
}

export function unsysCanvasProbeDiagramLayout(
  nodes: readonly UnsysCanvasProbeDiagramNode[],
  width = 320,
  height = 128,
): { id: string; x: number; y: number }[] {
  const n = Math.max(1, nodes.length);
  const cx = width / 2;
  const cy = height / 2;
  const rx = Math.min(width, 280) / 2 - 28;
  const ry = height / 2 - 18;
  return nodes.map((node, index) => {
    const angle = (Math.PI * 2 * index) / n - Math.PI / 2;
    return {
      id: node.id,
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    };
  });
}

export function unsysCanvasFormatProbeObservationStamp(
  observation: UnsysCanvasProbeObservation,
): string {
  if (observation.kind === "test") {
    return [
      observation.title,
      `${UNSYS_CANVAS_PROBE_TEST_LABELS.ifHolds}: ${observation.ifHolds}`,
      `${UNSYS_CANVAS_PROBE_TEST_LABELS.stress}: ${observation.stress}`,
      `${UNSYS_CANVAS_PROBE_TEST_LABELS.check}: ${observation.check}`,
    ].join("\n");
  }
  if (observation.kind === "table") {
    const head = observation.columns.join(" | ");
    const body = observation.rows.map((row) => row.join(" | "));
    return [observation.title, head, ...body].join("\n");
  }
  if (observation.kind === "diagram") {
    const edges = observation.edges.map((edge) => {
      const from = observation.nodes.find((node) => node.id === edge.from)?.label || edge.from;
      const to = observation.nodes.find((node) => node.id === edge.to)?.label || edge.to;
      return edge.label ? `${from} -> ${to} (${edge.label})` : `${from} -> ${to}`;
    });
    return [observation.title, ...edges].join("\n");
  }
  const params = unsysCanvasProbeParams(observation.sliders);
  const bits = Object.entries(params).map(
    ([name, value]) => `${name}=${unsysCanvasFormatProbeValue(value)}`,
  );
  return [
    observation.title,
    `$${observation.expression}$`,
    bits.join("  "),
  ]
    .filter(Boolean)
    .join("\n");
}

export function unsysCanvasProbeObserveUserPrompt(input: {
  shape?: UnsysCanvasProbeShapeId | null;
  hunch?: string | null;
  frontier?: string | null;
  prior?: string | null;
}): string {
  const shape = isShapeId(input.shape) ? input.shape : "auto";
  return [
    `shape=${shape}`,
    "Hunch or question:",
    String(input.hunch || "").trim() || "(empty hunch; use the frontier)",
    "",
    "Frontier in scope (selected marks, or latest hot marks if nothing is selected):",
    String(input.frontier || "").trim() || "(empty frontier)",
    input.prior ? `Compressed prior:\n${input.prior}` : "",
    "",
    "Return ONE observation primitive as JSON only. Domain-agnostic: biology, humanities, history, systems, product, math.",
    "If shape=auto, pick the best primitive. Use curve ONLY for a quantitative expression with named parameters.",
    "test: {\"kind\":\"test\",\"title\":\"...\",\"ifHolds\":\"...\",\"stress\":\"...\",\"check\":\"...\"}",
    "table: {\"kind\":\"table\",\"title\":\"...\",\"columns\":[\"A\",\"B\"],\"rows\":[[\"...\",\"...\"]]} (2-4 columns, 2-6 rows)",
    "diagram: {\"kind\":\"diagram\",\"title\":\"...\",\"nodes\":[{\"id\":\"a\",\"label\":\"...\"}],\"edges\":[{\"from\":\"a\",\"to\":\"b\",\"label\":\"...\"}]} (2-8 nodes)",
    "curve: {\"kind\":\"curve\",\"title\":\"...\",\"expression\":\"...\",\"independent\":\"t\",\"sliders\":[{\"name\":\"t\",\"min\":0,\"max\":10,\"step\":0.1,\"value\":1}]}",
    "2-3 short lines for test. No essays. No markdown fences.",
  ]
    .filter((line) => line !== "")
    .join("\n");
}
