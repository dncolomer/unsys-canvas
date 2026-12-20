/**
 * Run reply parser and renderers: tables, charts, diagrams, and images
 * become aligned Excalidraw skeletons instead of leftover prose.
 */
import { extractJsonObject } from "@/lib/work-canvas/work-canvas-xai-parse";
import {
  normalizeExtraSkeletons,
  type UnsysCanvasFiles,
  type UnsysCanvasSkeleton,
} from "@/lib/work-canvas/work-canvas-scene";

const INK = "#1d1d1d";
const FILL = "#f4f4f5";
const ACCENT = "#2563eb";

export type UnsysCanvasAskImage = {
  dataURL?: string;
  url?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  fileId?: string;
};

export type UnsysCanvasRunVisualKind = "table" | "chart" | "diagram" | "graph";

export type UnsysCanvasTableSpec = {
  columns: string[];
  rows: string[][];
  title?: string;
};

export type UnsysCanvasChartSpec = {
  type?: "bar" | "line" | "scatter";
  kind?: "bar" | "line" | "scatter";
  title?: string;
  xLabel?: string;
  yLabel?: string;
  labels?: string[];
  values?: number[];
  series?: Array<{ name?: string; values?: number[]; points?: Array<{ x: number; y: number }> }>;
};

export type UnsysCanvasDiagramSpec = {
  nodes?: Array<{ id?: string; label: string }>;
  edges?: Array<{ from: string; to: string; label?: string }>;
};

export type UnsysCanvasRunVisualParse = {
  text: string;
  elements: UnsysCanvasSkeleton[];
  files: UnsysCanvasFiles;
  visualKind: UnsysCanvasRunVisualKind | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function finite(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clip(value: unknown, max = 240): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function textBox(
  text: string,
  x: number,
  y: number,
  opts?: { fontSize?: number; width?: number; height?: number; color?: string },
): UnsysCanvasSkeleton {
  return {
    type: "text",
    x,
    y,
    text,
    fontSize: opts?.fontSize ?? 16,
    width: opts?.width,
    height: opts?.height ?? 22,
    strokeColor: opts?.color ?? INK,
  };
}

function rect(
  x: number,
  y: number,
  width: number,
  height: number,
  opts?: { fill?: string; stroke?: string },
): UnsysCanvasSkeleton {
  return {
    type: "rectangle",
    x,
    y,
    width,
    height,
    backgroundColor: opts?.fill ?? FILL,
    strokeColor: opts?.stroke ?? INK,
    fillStyle: "solid",
  };
}

export function renderUnsysCanvasTableSpec(spec: UnsysCanvasTableSpec): UnsysCanvasSkeleton[] {
  const columns = spec.columns.map((col) => clip(col, 48));
  const rows = spec.rows.map((row) => columns.map((_, i) => clip(row[i] ?? "", 64)));
  if (!columns.length) return [];
  const colW = 110;
  const rowH = 32;
  const originX = 0;
  const originY = spec.title ? 28 : 0;
  const out: UnsysCanvasSkeleton[] = [];
  if (spec.title) out.push(textBox(spec.title, originX, 0, { fontSize: 18 }));
  columns.forEach((col, i) => {
    const x = originX + i * colW;
    out.push(rect(x, originY, colW, rowH, { fill: "#e4e4e7" }));
    out.push(textBox(col, x + 8, originY + 6, { fontSize: 14, width: colW - 16 }));
  });
  rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      const x = originX + c * colW;
      const y = originY + (r + 1) * rowH;
      out.push(rect(x, y, colW, rowH, { fill: r % 2 ? "#fafafa" : FILL }));
      out.push(textBox(cell, x + 8, y + 6, { fontSize: 14, width: colW - 16 }));
    });
  });
  return out;
}

export function renderUnsysCanvasChartSpec(spec: UnsysCanvasChartSpec): UnsysCanvasSkeleton[] {
  const type = spec.type || spec.kind || "bar";
  const labels = (spec.labels ?? []).map((label) => clip(label, 24));
  const series = spec.series?.length
    ? spec.series
    : [{ values: spec.values ?? [] }];
  const values = series[0]?.values ?? [];
  const count = Math.max(labels.length, values.length, 1);
  const plotW = 360;
  const plotH = 180;
  const left = 48;
  const top = spec.title ? 36 : 12;
  const out: UnsysCanvasSkeleton[] = [];
  if (spec.title) out.push(textBox(spec.title, left, 0, { fontSize: 18 }));
  out.push({
    type: "line",
    x: left,
    y: top,
    width: 0,
    height: plotH,
    points: [
      [0, 0],
      [0, plotH],
    ],
    strokeColor: INK,
  });
  out.push({
    type: "line",
    x: left,
    y: top + plotH,
    width: plotW,
    height: 0,
    points: [
      [0, 0],
      [plotW, 0],
    ],
    strokeColor: INK,
  });
  const max = Math.max(1, ...values.map((n) => Math.abs(finite(n))));
  const gap = plotW / count;
  if (type === "line" || type === "scatter") {
    const pts: number[][] = [];
    for (let i = 0; i < count; i += 1) {
      const v = finite(values[i]);
      const x = gap * i + gap / 2;
      const y = plotH - (v / max) * (plotH - 8);
      pts.push([x, y]);
      out.push({
        type: "ellipse",
        x: left + x - 4,
        y: top + y - 4,
        width: 8,
        height: 8,
        backgroundColor: ACCENT,
        strokeColor: ACCENT,
        fillStyle: "solid",
      });
      const label = labels[i];
      if (label) out.push(textBox(label, left + x - 16, top + plotH + 8, { fontSize: 12 }));
    }
    if (type === "line" && pts.length >= 2) {
      out.push({
        type: "line",
        x: left,
        y: top,
        width: plotW,
        height: plotH,
        points: pts,
        strokeColor: ACCENT,
      });
    }
  } else {
    const barW = Math.max(12, gap * 0.55);
    for (let i = 0; i < count; i += 1) {
      const v = finite(values[i]);
      const h = Math.max(4, (Math.abs(v) / max) * (plotH - 8));
      const x = left + gap * i + (gap - barW) / 2;
      const y = top + plotH - h;
      out.push(rect(x, y, barW, h, { fill: ACCENT, stroke: ACCENT }));
      const label = labels[i];
      if (label) out.push(textBox(label, x, top + plotH + 8, { fontSize: 12, width: barW + 12 }));
    }
  }
  if (spec.yLabel) out.push(textBox(spec.yLabel, 0, top, { fontSize: 12 }));
  if (spec.xLabel) out.push(textBox(spec.xLabel, left + plotW / 2 - 24, top + plotH + 28, { fontSize: 12 }));
  return out;
}

export function renderUnsysCanvasDiagramSpec(spec: UnsysCanvasDiagramSpec): UnsysCanvasSkeleton[] {
  const nodes = (spec.nodes ?? []).filter((node) => clip(node.label));
  if (!nodes.length) return [];
  const boxW = 140;
  const boxH = 48;
  const gap = 48;
  const out: UnsysCanvasSkeleton[] = [];
  const placed = new Map<string, { x: number; y: number }>();
  nodes.forEach((node, i) => {
    const x = i * (boxW + gap);
    const y = 0;
    const id = String(node.id || node.label);
    placed.set(id, { x, y });
    placed.set(node.label, { x, y });
    out.push({
      type: "rectangle",
      x,
      y,
      width: boxW,
      height: boxH,
      backgroundColor: FILL,
      strokeColor: INK,
      fillStyle: "solid",
      label: { text: clip(node.label, 48) },
    });
  });
  for (const edge of spec.edges ?? []) {
    const from = placed.get(edge.from);
    const to = placed.get(edge.to);
    if (!from || !to) continue;
    const x1 = from.x + boxW;
    const y1 = from.y + boxH / 2;
    const x2 = to.x;
    const y2 = to.y + boxH / 2;
    out.push({
      type: "arrow",
      x: x1,
      y: y1,
      width: x2 - x1,
      height: y2 - y1,
      points: [
        [0, 0],
        [x2 - x1, y2 - y1],
      ],
      strokeColor: INK,
      endArrowhead: "arrow",
    });
    if (edge.label) {
      out.push(textBox(clip(edge.label, 32), (x1 + x2) / 2 - 16, y1 - 18, { fontSize: 12 }));
    }
  }
  return out;
}

function parseTable(rec: Record<string, unknown> | null): UnsysCanvasTableSpec | null {
  if (!rec) return null;
  const table = asRecord(rec.table) ?? (Array.isArray(rec.columns) ? rec : null);
  if (!table) return null;
  const columns = Array.isArray(table.columns)
    ? table.columns.map((col) => clip(col, 48)).filter(Boolean)
    : [];
  const rows = Array.isArray(table.rows)
    ? table.rows
        .filter((row) => Array.isArray(row))
        .map((row) => (row as unknown[]).map((cell) => clip(cell, 64)))
    : [];
  if (!columns.length || !rows.length) return null;
  return { columns, rows, title: clip(table.title || rec.title, 80) || undefined };
}

function parseChart(rec: Record<string, unknown> | null): UnsysCanvasChartSpec | null {
  if (!rec) return null;
  const chart = asRecord(rec.chart) ?? asRecord(rec.graph);
  if (!chart) return null;
  const values = Array.isArray(chart.values)
    ? chart.values.map((n) => finite(n))
    : Array.isArray(chart.data)
      ? (chart.data as unknown[]).map((n) => finite(n))
      : [];
  const labels = Array.isArray(chart.labels) ? chart.labels.map((label) => clip(label, 24)) : [];
  const series = Array.isArray(chart.series)
    ? chart.series
        .map((item) => asRecord(item))
        .filter((item): item is Record<string, unknown> => Boolean(item))
        .map((item) => ({
          name: clip(item.name, 32) || undefined,
          values: Array.isArray(item.values) ? item.values.map((n) => finite(n)) : undefined,
        }))
    : undefined;
  if (!values.length && !series?.some((row) => row.values?.length)) return null;
  const kind = String(chart.type || chart.kind || "bar");
  return {
    type: kind === "line" || kind === "scatter" ? kind : "bar",
    title: clip(chart.title, 80) || undefined,
    xLabel: clip(chart.xLabel || chart.x_label, 32) || undefined,
    yLabel: clip(chart.yLabel || chart.y_label, 32) || undefined,
    labels,
    values,
    series,
  };
}

function parseDiagram(rec: Record<string, unknown> | null): UnsysCanvasDiagramSpec | null {
  if (!rec) return null;
  const diagram = asRecord(rec.diagram) ?? asRecord(rec.visual);
  const nodesRaw = diagram && Array.isArray(diagram.nodes) ? diagram.nodes : rec.nodes;
  if (!Array.isArray(nodesRaw) || !nodesRaw.length) return null;
  const nodes = nodesRaw
    .map((item) => {
      if (typeof item === "string") return { label: clip(item, 48) };
      const row = asRecord(item);
      if (!row) return null;
      const label = clip(row.label || row.text || row.id, 48);
      if (!label) return null;
      return { id: clip(row.id, 40) || label, label };
    })
    .filter((item): item is { id: string; label: string } => Boolean(item));
  if (!nodes.length) return null;
  const edgesRaw = (diagram && Array.isArray(diagram.edges) ? diagram.edges : rec.edges) ?? [];
  const edges = Array.isArray(edgesRaw)
    ? edgesRaw
        .map((item) => asRecord(item))
        .filter((item): item is Record<string, unknown> => Boolean(item))
        .map((item) => ({
          from: clip(item.from || item.source, 40),
          to: clip(item.to || item.target, 40),
          label: clip(item.label, 32) || undefined,
        }))
        .filter((edge) => edge.from && edge.to)
    : [];
  return { nodes, edges };
}

export function parseUnsysCanvasMarkdownTable(text: string): UnsysCanvasTableSpec | null {
  const lines = String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|") && line.endsWith("|"));
  if (lines.length < 2) return null;
  const cells = (line: string) =>
    line
      .slice(1, -1)
      .split("|")
      .map((cell) => cell.trim());
  const header = cells(lines[0]!);
  const divider = lines[1]!;
  if (!/^\|?\s*:?-{3,}/.test(divider.replace(/\|/g, "|"))) {
    if (!divider.includes("---")) return null;
  }
  const rows = lines.slice(2).map(cells).filter((row) => row.some(Boolean));
  if (!header.length || !rows.length) return null;
  return { columns: header, rows };
}

function mimeFromDataUrl(dataURL: string): string {
  const match = dataURL.match(/^data:([^;,]+)/i);
  return match?.[1] || "image/png";
}

export function unsysCanvasFilesFromAskImages(
  images: readonly UnsysCanvasAskImage[] | null | undefined,
): { files: UnsysCanvasFiles; elements: UnsysCanvasSkeleton[] } {
  const files: UnsysCanvasFiles = {};
  const elements: UnsysCanvasSkeleton[] = [];
  (images ?? []).forEach((image, index) => {
    const dataURL = String(image.dataURL || image.url || "").trim();
    if (!dataURL) return;
    const fileId = String(image.fileId || `run-image-${index + 1}`).trim();
    const mimeType = String(image.mimeType || mimeFromDataUrl(dataURL) || "image/png");
    files[fileId] = { id: fileId, dataURL, mimeType };
    elements.push({
      type: "image",
      fileId,
      width: finite(image.width, 320) || 320,
      height: finite(image.height, 240) || 240,
      x: 0,
      y: index * 260,
    });
  });
  return { files, elements };
}

function collectImages(rec: Record<string, unknown> | null): UnsysCanvasAskImage[] {
  if (!rec) return [];
  const out: UnsysCanvasAskImage[] = [];
  const push = (value: unknown) => {
    if (typeof value === "string" && value.trim()) {
      out.push({ dataURL: value.trim() });
      return;
    }
    const row = asRecord(value);
    if (!row) return;
    const dataURL = String(row.dataURL || row.dataUrl || row.url || row.src || "").trim();
    if (!dataURL) return;
    out.push({
      dataURL,
      url: typeof row.url === "string" ? row.url : undefined,
      mimeType: typeof row.mimeType === "string" ? row.mimeType : undefined,
      width: finite(row.width) || undefined,
      height: finite(row.height) || undefined,
      fileId: typeof row.fileId === "string" ? row.fileId : undefined,
    });
  };
  push(rec.image);
  if (Array.isArray(rec.images)) rec.images.forEach(push);
  return out;
}

function collectFiles(rec: Record<string, unknown> | null): UnsysCanvasFiles {
  const files = rec?.files;
  if (!files || typeof files !== "object" || Array.isArray(files)) return {};
  const out: UnsysCanvasFiles = {};
  for (const [id, value] of Object.entries(files as Record<string, unknown>)) {
    if (!id || !value || typeof value !== "object") continue;
    out[id] = value;
  }
  return out;
}

export function parseUnsysCanvasRunVisuals(raw: string | null | undefined): UnsysCanvasRunVisualParse {
  const source = String(raw || "").trim();
  const rec = extractJsonObject(source);
  const table = parseTable(rec);
  const chart = parseChart(rec);
  const diagram = parseDiagram(rec);
  const markdownTable = table ? null : parseUnsysCanvasMarkdownTable(source);
  const images = unsysCanvasFilesFromAskImages(collectImages(rec));
  const fileMap = { ...collectFiles(rec), ...images.files };
  const extra = normalizeExtraSkeletons(rec?.elements ?? rec?.canvas_elements);
  const rendered: UnsysCanvasSkeleton[] = [];
  let visualKind: UnsysCanvasRunVisualKind | null = null;
  if (table || markdownTable) {
    rendered.push(...renderUnsysCanvasTableSpec((table ?? markdownTable)!));
    visualKind = "table";
  } else if (chart) {
    rendered.push(...renderUnsysCanvasChartSpec(chart));
    visualKind = chart.type === "line" || chart.type === "scatter" ? "graph" : "chart";
  } else if (diagram) {
    rendered.push(...renderUnsysCanvasDiagramSpec(diagram));
    visualKind = "diagram";
  }
  if (images.elements.length) {
    rendered.push(...images.elements);
  }
  const text =
    clip(rec?.text || rec?.message || rec?.result || rec?.caption, 4_000) ||
    (rendered.length ? "" : source);
  return {
    text,
    elements: [...rendered, ...extra],
    files: fileMap,
    visualKind,
  };
}

export function looksLikeUnsysCanvasVisualRequest(text: string): boolean {
  return /\b(chart|graph|plot|table|diagram|flowchart|axis|bar chart|scatter)\b/i.test(text);
}
