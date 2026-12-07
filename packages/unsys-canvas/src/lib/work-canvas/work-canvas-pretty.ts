/**
 * Pretty: a faithful tidy-up of the selected marks.
 *
 * The result is built in code from the marks themselves. Every shape, text,
 * arrow and line is copied with a fresh id. Text stays inside its shape, arrows
 * keep their source and target, and the relative layout stays. Only the look
 * gets neater: aligned rows and columns, even spacing, matching box sizes, one
 * clean font, straight arrows. The model may only offer corrected wording for
 * marks that already exist (typos, spacing, LaTeX). It never adds a mark.
 * Leaf module: no imports from the command or registry modules.
 */
import { extractJsonObject } from "@/lib/work-canvas/work-canvas-xai-parse";
import { unsysCanvasMarkRect, type UnsysCanvasRect } from "@/lib/work-canvas/work-canvas-geometry";
import {
  BOARD_INSTRUCTION_NOTE_KEY,
  DEFAULT_LINE_HEIGHT,
  UNSYS_CANVAS_FONT_FAMILY,
  nextElementId,
  wrapUnsysCanvasText,
  type UnsysCanvasElement,
} from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_PRETTY_KEY = "ilePretty" as const;
/** Source mark id, kept on every tidied copy so a result can be traced back. */
export const UNSYS_CANVAS_PRETTY_SOURCE_KEY = "ilePrettyFrom" as const;

const GRID = 20;
const PAD_X = 16;
const PAD_Y = 12;
const FONT_STEPS = [16, 20, 28, 36] as const;
const GAP_TEXT = 8;
const GAP_NODE = 24;
const GAP_LINKED = 80;
const ATTACH_REACH = 24;
const ARROW_GAP = 4;
const BOX_TYPES = new Set(["rectangle", "diamond", "ellipse"]);

type Kind = "box" | "text" | "opaque";

type Node = {
  src: UnsysCanvasElement;
  newId: string;
  kind: Kind;
  label: UnsysCanvasElement | null;
  /** Original rectangle. */
  ox: number;
  oy: number;
  ow: number;
  oh: number;
  /** Tidied size and centre. */
  w: number;
  h: number;
  cx: number;
  cy: number;
  fontSize: number;
  text: string;
  wrapped: string;
  didWrap: boolean;
  labelW: number;
  labelH: number;
};

type Pt = { x: number; y: number };

export type UnsysCanvasPrettyResult = {
  elements: UnsysCanvasElement[];
  /** Tidied copy at the left edge of the layout (top-most on ties). */
  leadId: string | null;
  /** Source mark at the right edge of the selection (top-most on ties). */
  hostId: string | null;
  /** Source id to tidied id. */
  idMap: Map<string, string>;
};

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function snapFont(size: number): number {
  let best: number = FONT_STEPS[1];
  let dist = Infinity;
  for (const step of FONT_STEPS) {
    const d = Math.abs(step - size);
    if (d < dist) {
      dist = d;
      best = step;
    }
  }
  return best;
}

function snapGrid(value: number): number {
  return Math.max(GRID, Math.round(value / GRID) * GRID);
}

/**
 * Size a text. Width follows the width the learner's own text measured at (so a
 * line is not wrapped just because our estimate is wider than the real font).
 * Only explicit line breaks and very long lines are wrapped.
 */
function textSize(text: string, fontSize: number, maxWidth: number, charFactor = 0.55) {
  const charW = Math.max(4, fontSize * charFactor);
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const longest = lines.reduce((m, line) => Math.max(m, line.length), 0);
  if (longest * charW <= maxWidth) {
    return {
      wrapped: lines.join("\n"),
      width: Math.max(8, Math.ceil(longest * charW)),
      height: Math.max(fontSize, Math.ceil(lines.length * fontSize * DEFAULT_LINE_HEIGHT)),
      didWrap: false,
    };
  }
  const wrapped = wrapUnsysCanvasText(text, maxWidth, fontSize);
  const wrappedLongest = wrapped.text.split("\n").reduce((m, line) => Math.max(m, line.length), 0);
  return {
    wrapped: wrapped.text,
    width: Math.max(8, Math.min(maxWidth, Math.ceil(wrappedLongest * charW))),
    height: Math.max(fontSize, Math.ceil(wrapped.lineCount * fontSize * DEFAULT_LINE_HEIGHT)),
    didWrap: wrapped.text !== wrapped.originalText,
  };
}

/** Average glyph width as a share of the font size, read from a measured text. */
function charFactorOf(el: UnsysCanvasElement | null | undefined): number {
  if (!el || el.type !== "text") return 0.55;
  const fontSize = num(el.fontSize, 20);
  const text = String(el.text ?? el.originalText ?? "");
  const longest = text.split("\n").reduce((m, line) => Math.max(m, line.length), 0);
  const width = num(el.width);
  if (longest < 4 || width <= 0 || fontSize <= 0) return 0.55;
  return Math.min(0.62, Math.max(0.4, width / (longest * fontSize)));
}

function sourceText(el: UnsysCanvasElement): string {
  return String(el.originalText ?? el.text ?? "")
    .replace(/\r\n/g, "\n")
    .trim();
}

function rectOf(el: UnsysCanvasElement): UnsysCanvasRect {
  return (
    unsysCanvasMarkRect(el) ?? {
      minX: num(el.x),
      minY: num(el.y),
      maxX: num(el.x) + Math.max(1, num(el.width)),
      maxY: num(el.y) + Math.max(1, num(el.height)),
    }
  );
}

/** Levenshtein distance, capped by the longer length. Small strings only. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

const PLACEHOLDER_EDIT = /^(selected mark|mark|text|label|title|header|heading|note|placeholder|untitled|pretty)$/i;

/**
 * A model edit is only taken when it still reads as the same mark: a typo or
 * format fix, or the same content written as LaTeX. Anything that looks like
 * new content or a placeholder keeps the learner's own text.
 */
export function acceptUnsysCanvasPrettyEdit(original: string, edit: unknown): string | null {
  if (typeof edit !== "string") return null;
  const next = edit.replace(/\r\n/g, "\n").trim();
  const before = String(original || "").trim();
  if (!next || next === before) return null;
  if (PLACEHOLDER_EDIT.test(next)) return null;
  if (next.length > before.length * 2.5 + 12) return null;
  const squash = (s: string) => s.toLowerCase().replace(/[\s$\\{}]/g, "");
  const a = squash(before);
  const b = squash(next);
  if (!b) return null;
  const longest = Math.max(a.length, b.length);
  if (longest > 400) return null;
  const hasMath = /\$|\\[a-z]+/i.test(next);
  const ratio = editDistance(a, b) / longest;
  if (ratio > (hasMath ? 0.75 : 0.45)) return null;
  return next;
}

/** Read corrected wording from a model reply: {"marks":[{"id","text"}]}. */
export function parseUnsysCanvasPrettyEdits(raw: string | null | undefined): Record<string, string> {
  const parsed = extractJsonObject(String(raw || ""));
  if (!parsed) return {};
  const out: Record<string, string> = {};
  const list = Array.isArray(parsed.marks) ? parsed.marks : Array.isArray(parsed.edits) ? parsed.edits : [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (id && typeof rec.text === "string") out[id] = rec.text;
  }
  const map = parsed.edits;
  if (map && typeof map === "object" && !Array.isArray(map)) {
    for (const [id, text] of Object.entries(map as Record<string, unknown>)) {
      if (typeof text === "string") out[id] = text;
    }
  }
  return out;
}

function cluster(values: number[], tol: (i: number, mean: number) => number): number[][] {
  const order = values.map((v, i) => i).sort((a, b) => values[a]! - values[b]!);
  const groups: number[][] = [];
  let sum = 0;
  for (const i of order) {
    const cur = groups[groups.length - 1];
    if (cur) {
      const mean = sum / cur.length;
      if (Math.abs(values[i]! - mean) <= tol(i, mean)) {
        cur.push(i);
        sum += values[i]!;
        continue;
      }
    }
    groups.push([i]);
    sum = values[i]!;
  }
  return groups;
}

function nodeRect(n: Node): UnsysCanvasRect {
  return { minX: n.cx - n.w / 2, maxX: n.cx + n.w / 2, minY: n.cy - n.h / 2, maxY: n.cy + n.h / 2 };
}

function boundaryPoint(n: Node, dx: number, dy: number, gap: number): Pt {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const hw = n.w / 2;
  const hh = n.h / 2;
  let t: number;
  const type = n.src.type;
  if (type === "ellipse") {
    t = 1 / Math.sqrt((ux / hw) ** 2 + (uy / hh) ** 2);
  } else if (type === "diamond") {
    t = 1 / (Math.abs(ux) / hw + Math.abs(uy) / hh);
  } else {
    t = Math.min(Math.abs(ux) > 1e-9 ? hw / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-9 ? hh / Math.abs(uy) : Infinity);
  }
  return { x: n.cx + ux * (t + gap), y: n.cy + uy * (t + gap) };
}

function distanceToRect(p: Pt, r: UnsysCanvasRect): number {
  const dx = Math.max(r.minX - p.x, 0, p.x - r.maxX);
  const dy = Math.max(r.minY - p.y, 0, p.y - r.maxY);
  return Math.hypot(dx, dy);
}

function snapDirection(dx: number, dy: number): { ux: number; uy: number } {
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4;
  const snapped = Math.round(angle / step) * step;
  const use = Math.abs(angle - snapped) <= (12 * Math.PI) / 180 ? snapped : angle;
  return { ux: Math.cos(use), uy: Math.sin(use) };
}

function freshElement(src: UnsysCanvasElement, patch: Partial<UnsysCanvasElement>, groupMap: Map<string, string>) {
  const customData = { ...(src.customData ?? {}) } as Record<string, unknown>;
  delete customData[BOARD_INSTRUCTION_NOTE_KEY];
  customData[UNSYS_CANVAS_PRETTY_KEY] = true;
  customData[UNSYS_CANVAS_PRETTY_SOURCE_KEY] = src.id;
  const groupIds = (Array.isArray(src.groupIds) ? src.groupIds : []).map((g) => {
    if (!groupMap.has(g)) groupMap.set(g, nextElementId("ileg"));
    return groupMap.get(g)!;
  });
  return {
    ...src,
    ...patch,
    groupIds,
    frameId: null,
    isDeleted: false,
    locked: false,
    link: src.link ?? null,
    seed: Math.floor(Math.random() * 2 ** 31),
    version: 1,
    versionNonce: Math.floor(Math.random() * 2 ** 31),
    updated: Date.now(),
    customData,
  } as UnsysCanvasElement;
}

/**
 * Build the tidied copies. `selected` must already include bound text. Returns
 * null when nothing usable is selected. Output is in board coordinates near the
 * original marks; the caller moves it into place.
 */
export function tidyUnsysCanvasSelection(
  scene: readonly UnsysCanvasElement[],
  selected: readonly UnsysCanvasElement[],
  options: { edits?: Record<string, string> | null } = {},
): UnsysCanvasPrettyResult | null {
  const live = selected.filter((el) => el && !el.isDeleted);
  if (!live.length) return null;
  const byId = new Map(live.map((el) => [el.id, el]));
  const edits = options.edits ?? {};
  // A selected caption keeps its shape, so containment survives.
  for (const el of [...live]) {
    const cid = typeof el.containerId === "string" ? el.containerId : "";
    if (el.type === "text" && cid && !byId.has(cid)) {
      const parent = scene.find((s) => s.id === cid && !s.isDeleted);
      if (parent) {
        byId.set(parent.id, parent);
        live.push(parent);
      }
    }
  }

  const textFor = (el: UnsysCanvasElement): string => {
    const original = sourceText(el);
    const edit = acceptUnsysCanvasPrettyEdit(original, edits[el.id]);
    return edit ?? original;
  };

  const labelByContainer = new Map<string, UnsysCanvasElement>();
  for (const el of live) {
    const cid = typeof el.containerId === "string" ? el.containerId : "";
    if (el.type === "text" && cid && byId.has(cid)) labelByContainer.set(cid, el);
  }
  const labelIds = new Set([...labelByContainer.values()].map((l) => l.id));
  const arrows = live.filter((el) => el.type === "arrow");

  const nodes: Node[] = [];
  for (const el of live) {
    if (el.type === "arrow" || labelIds.has(el.id)) continue;
    const r = rectOf(el);
    const base = {
      src: el,
      newId: nextElementId("ilep"),
      label: null as UnsysCanvasElement | null,
      ox: r.minX,
      oy: r.minY,
      ow: Math.max(1, r.maxX - r.minX),
      oh: Math.max(1, r.maxY - r.minY),
      labelW: 0,
      labelH: 0,
      fontSize: 20,
      text: "",
      wrapped: "",
      didWrap: false,
    };
    if (el.type === "text") {
      const text = textFor(el);
      if (!text) continue;
      const fontSize = snapFont(num(el.fontSize, 20));
      const size = textSize(text, fontSize, 520, charFactorOf(el));
      nodes.push({
        ...base,
        kind: "text",
        w: size.width,
        h: size.height,
        cx: base.ox + size.width / 2,
        cy: base.oy + size.height / 2,
        fontSize,
        text,
        wrapped: size.wrapped,
        didWrap: size.didWrap,
      });
    } else if (BOX_TYPES.has(el.type)) {
      const label = labelByContainer.get(el.id) ?? null;
      const text = label ? textFor(label) : "";
      const fontSize = snapFont(num(label?.fontSize, 20));
      let w = snapGrid(base.ow);
      let h = snapGrid(base.oh);
      let size = { wrapped: "", width: 0, height: 0, didWrap: false };
      if (text) {
        size = textSize(text, fontSize, Math.min(360, Math.max(96, base.ow - 2 * PAD_X)), charFactorOf(label));
        const fx = el.type === "ellipse" ? 1.45 : el.type === "diamond" ? 2 : 1;
        const fy = el.type === "ellipse" ? 1.45 : el.type === "diamond" ? 2 : 1;
        w = Math.max(w, snapGrid(size.width * fx + 2 * PAD_X));
        h = Math.max(h, snapGrid(size.height * fy + 2 * PAD_Y));
      }
      nodes.push({
        ...base,
        kind: "box",
        label: text ? label : null,
        w,
        h,
        cx: base.ox + base.ow / 2,
        cy: base.oy + base.oh / 2,
        fontSize,
        text,
        wrapped: size.wrapped,
        didWrap: size.didWrap,
        labelW: size.width,
        labelH: size.height,
      });
    } else {
      nodes.push({
        ...base,
        kind: "opaque",
        w: base.ow,
        h: base.oh,
        cx: base.ox + base.ow / 2,
        cy: base.oy + base.oh / 2,
      });
    }
  }
  if (!nodes.length && !arrows.length) return null;

  // Matching sizes: boxes of one type that are close in size share the largest.
  for (const type of BOX_TYPES) {
    const boxes = nodes.filter((n) => n.kind === "box" && n.src.type === type);
    const used = new Set<Node>();
    for (const a of boxes) {
      if (used.has(a)) continue;
      const group = boxes.filter(
        (b) => !used.has(b) && Math.abs(b.w - a.w) <= a.w * 0.35 && Math.abs(b.h - a.h) <= a.h * 0.35,
      );
      group.forEach((b) => used.add(b));
      if (group.length < 2) continue;
      const w = Math.max(...group.map((b) => b.w));
      const h = Math.max(...group.map((b) => b.h));
      for (const b of group) {
        b.w = w;
        b.h = h;
      }
    }
  }

  const left = (n: Node) => n.cx - n.w / 2;
  // Rows: shared vertical centre.
  const rows = cluster(nodes.map((n) => n.cy), (i) => Math.max(16, 0.4 * nodes[i]!.h));
  for (const group of rows) {
    if (group.length < 2) continue;
    const mean = group.reduce((s, i) => s + nodes[i]!.cy, 0) / group.length;
    for (const i of group) nodes[i]!.cy = mean;
  }
  // Columns: shared left edge for text, shared centre for shapes.
  const columnPass = (pick: (n: Node) => boolean, anchor: (n: Node) => number, apply: (n: Node, v: number) => void) => {
    const members = nodes.filter(pick);
    const groups = cluster(members.map(anchor), (i) => Math.max(16, 0.2 * Math.min(members[i]!.w, 400)));
    for (const group of groups) {
      if (group.length < 2) continue;
      const mean = group.reduce((s, i) => s + anchor(members[i]!), 0) / group.length;
      for (const i of group) apply(members[i]!, mean);
    }
  };
  columnPass((n) => n.kind === "text", left, (n, v) => {
    n.cx = v + n.w / 2;
  });
  columnPass((n) => n.kind !== "text", (n) => n.cx, (n, v) => {
    n.cx = v;
  });

  // Even spacing along a clean row or column (not in a grid, where it would break columns).
  const rowGroups = cluster(nodes.map((n) => n.cy), () => 0.5).filter((g) => g.length >= 2);
  const colGroups = cluster(
    nodes.map((n) => (n.kind === "text" ? left(n) : n.cx) + (n.kind === "text" ? 100000 : 0)),
    (i) => Math.max(16, 0.2 * Math.min(nodes[i]!.w, 400)),
  ).filter((g) => g.length >= 2);
  const isGrid = rowGroups.length >= 2 && colGroups.length >= 2;
  const spread = (indexes: number[], axis: "x" | "y") => {
    if (indexes.length < 3) return;
    const list = indexes
      .map((i) => nodes[i]!)
      .sort((a, b) => (axis === "x" ? a.cx - b.cx : a.cy - b.cy));
    const gaps: number[] = [];
    for (let k = 0; k < list.length - 1; k += 1) {
      const a = nodeRect(list[k]!);
      const b = nodeRect(list[k + 1]!);
      gaps.push(axis === "x" ? b.minX - a.maxX : b.minY - a.maxY);
    }
    if (gaps.some((g) => g <= 0)) return;
    // Loose text lines are always evened out; shapes only when their gaps are already close.
    const allText = list.every((n) => n.kind === "text");
    if (!allText && Math.max(...gaps) > 2.5 * Math.min(...gaps)) return;
    const mean = Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length);
    for (let k = 1; k < list.length; k += 1) {
      const prev = nodeRect(list[k - 1]!);
      const cur = list[k]!;
      if (axis === "x") cur.cx = prev.maxX + mean + cur.w / 2;
      else cur.cy = prev.maxY + mean + cur.h / 2;
    }
  };
  if (!isGrid) {
    for (const g of rowGroups) spread(g, "x");
    for (const g of colGroups) spread(g, "y");
  }

  // Connections (explicit bindings first, then arrow ends that sit on a shape).
  const nodeBySource = new Map<string, Node>();
  for (const n of nodes) {
    nodeBySource.set(n.src.id, n);
    if (n.label) nodeBySource.set(n.label.id, n);
  }
  const attachFor = (arrow: UnsysCanvasElement, end: "start" | "end", taken: Node | null): Node | null => {
    const binding = (end === "start" ? arrow.startBinding : arrow.endBinding) as { elementId?: string } | null | undefined;
    const bound = binding?.elementId ? nodeBySource.get(binding.elementId) : undefined;
    if (bound && bound !== taken) return bound;
    const pts = (arrow.points ?? [[0, 0]]) as number[][];
    const p = pts[end === "start" ? 0 : pts.length - 1] ?? [0, 0];
    const at = { x: num(arrow.x) + num(p[0]), y: num(arrow.y) + num(p[1]) };
    let best: Node | null = null;
    let dist = ATTACH_REACH;
    for (const n of nodes) {
      if (n === taken || n.kind === "text") continue;
      const d = distanceToRect(at, { minX: n.ox, minY: n.oy, maxX: n.ox + n.ow, maxY: n.oy + n.oh });
      if (d <= dist) {
        dist = d;
        best = n;
      }
    }
    return best;
  };
  type Link = { arrow: UnsysCanvasElement; from: Node | null; to: Node | null };
  const links: Link[] = arrows.map((arrow) => {
    const from = attachFor(arrow, "start", null);
    const to = attachFor(arrow, "end", from);
    return { arrow, from, to };
  });
  const linked = new Set<string>();
  const pairKey = (a: Node, b: Node) => (a.newId < b.newId ? `${a.newId}|${b.newId}` : `${b.newId}|${a.newId}`);
  for (const l of links) if (l.from && l.to) linked.add(pairKey(l.from, l.to));

  // Breathing room, wider where an arrow needs to be seen.
  for (let pass = 0; pass < 60; pass += 1) {
    let moved = false;
    const order = [...nodes].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
    for (let i = 0; i < order.length; i += 1) {
      for (let j = i + 1; j < order.length; j += 1) {
        const a = order[i]!;
        const b = order[j]!;
        const pad = linked.has(pairKey(a, b)) ? GAP_LINKED : a.kind === "text" && b.kind === "text" ? GAP_TEXT : GAP_NODE;
        const ra = nodeRect(a);
        const rb = nodeRect(b);
        const gapX = Math.max(rb.minX - ra.maxX, ra.minX - rb.maxX);
        const gapY = Math.max(rb.minY - ra.maxY, ra.minY - rb.maxY);
        if (gapX >= pad || gapY >= pad) continue;
        // Push apart along the axis the two marks already lean on.
        const horizontal = Math.abs(b.cx - a.cx) / (a.w + b.w) >= Math.abs(b.cy - a.cy) / (a.h + b.h);
        if (horizontal) {
          const sign = b.cx >= a.cx ? 1 : -1;
          b.cx += sign * (pad - gapX);
        } else {
          const sign = b.cy >= a.cy ? 1 : -1;
          b.cy += sign * (pad - gapY);
        }
        moved = true;
      }
    }
    if (!moved) break;
  }

  // ---------- Build elements ----------
  const groupMap = new Map<string, string>();
  const idMap = new Map<string, string>();
  const out: UnsysCanvasElement[] = [];
  const boundByNode = new Map<string, Array<{ id: string; type: string }>>();
  const addBound = (nodeId: string, entry: { id: string; type: string }) => {
    const list = boundByNode.get(nodeId) ?? [];
    list.push(entry);
    boundByNode.set(nodeId, list);
  };
  for (const n of nodes) idMap.set(n.src.id, n.newId);

  const arrowOut: UnsysCanvasElement[] = [];
  const labelOut: UnsysCanvasElement[] = [];
  const labelPos = (text: string, fontSize: number, cx: number, cy: number, factor: number) => {
    const size = textSize(text, fontSize, 360, factor);
    return { size, x: Math.round(cx - size.width / 2), y: Math.round(cy - size.height / 2) };
  };

  for (const l of links) {
    const { arrow, from, to } = l;
    const pts = (arrow.points ?? [[0, 0], [num(arrow.width), num(arrow.height)]]) as number[][];
    const p0 = pts[0] ?? [0, 0];
    const pN = pts[pts.length - 1] ?? [0, 0];
    const startAbs = { x: num(arrow.x) + num(p0[0]), y: num(arrow.y) + num(p0[1]) };
    const endAbs = { x: num(arrow.x) + num(pN[0]), y: num(arrow.y) + num(pN[1]) };
    let start: Pt;
    let end: Pt;
    if (from && to) {
      let dx = to.cx - from.cx;
      let dy = to.cy - from.cy;
      if (!dx && !dy) dx = 1;
      start = boundaryPoint(from, dx, dy, ARROW_GAP);
      end = boundaryPoint(to, -dx, -dy, ARROW_GAP);
    } else {
      const vx = endAbs.x - startAbs.x;
      const vy = endAbs.y - startAbs.y;
      const len = Math.max(60, Math.round((Math.hypot(vx, vy) || 80) / GRID) * GRID);
      const { ux, uy } = snapDirection(vx || 1e-6, vy);
      if (from) {
        start = boundaryPoint(from, ux, uy, ARROW_GAP);
        end = { x: start.x + ux * len, y: start.y + uy * len };
      } else if (to) {
        end = boundaryPoint(to, -ux, -uy, ARROW_GAP);
        start = { x: end.x - ux * len, y: end.y - uy * len };
      } else {
        start = startAbs;
        end = { x: start.x + ux * len, y: start.y + uy * len };
      }
    }
    const id = nextElementId("ilea");
    idMap.set(arrow.id, id);
    const el = freshElement(
      arrow,
      {
        id,
        x: Math.round(start.x),
        y: Math.round(start.y),
        width: Math.abs(Math.round(end.x) - Math.round(start.x)),
        height: Math.abs(Math.round(end.y) - Math.round(start.y)),
        points: [
          [0, 0],
          [Math.round(end.x) - Math.round(start.x), Math.round(end.y) - Math.round(start.y)],
        ],
        angle: 0,
        roughness: 0,
        strokeWidth: 2,
        roundness: null,
        elbowed: false,
        startBinding: from ? { elementId: from.newId, focus: 0, gap: ARROW_GAP } : null,
        endBinding: to ? { elementId: to.newId, focus: 0, gap: ARROW_GAP } : null,
        boundElements: null,
      },
      groupMap,
    );
    if (from) addBound(from.newId, { id, type: "arrow" });
    if (to) addBound(to.newId, { id, type: "arrow" });
    arrowOut.push(el);
    const caption = labelByContainer.get(arrow.id);
    if (caption) {
      const text = textFor(caption);
      if (text) {
        const fontSize = snapFont(num(caption.fontSize, 20));
        const mid = labelPos(text, fontSize, (start.x + end.x) / 2, (start.y + end.y) / 2, charFactorOf(caption));
        const labelId = nextElementId("ilet");
        idMap.set(caption.id, labelId);
        el.boundElements = [{ id: labelId, type: "text" }];
        labelOut.push(
          freshElement(
            caption,
            {
              id: labelId,
              x: mid.x,
              y: mid.y,
              width: mid.size.width,
              height: mid.size.height,
              text: mid.size.wrapped,
              originalText: text,
              fontSize,
              fontFamily: UNSYS_CANVAS_FONT_FAMILY,
              textAlign: "center",
              verticalAlign: "middle",
              containerId: id,
              autoResize: true,
              lineHeight: DEFAULT_LINE_HEIGHT,
              angle: 0,
              boundElements: null,
            },
            groupMap,
          ),
        );
      }
    }
  }

  const nodeOut: UnsysCanvasElement[] = [];
  for (const n of nodes) {
    const x = Math.round(n.cx - n.w / 2);
    const y = Math.round(n.cy - n.h / 2);
    if (n.kind === "text") {
      nodeOut.push(
        freshElement(
          n.src,
          {
            id: n.newId,
            x,
            y,
            width: n.w,
            height: n.h,
            text: n.wrapped,
            originalText: n.text,
            fontSize: n.fontSize,
            fontFamily: UNSYS_CANVAS_FONT_FAMILY,
            textAlign: "left",
            verticalAlign: "top",
            containerId: null,
            autoResize: !n.didWrap,
            lineHeight: DEFAULT_LINE_HEIGHT,
            angle: 0,
            boundElements: boundByNode.get(n.newId) ?? null,
          },
          groupMap,
        ),
      );
    } else if (n.kind === "box") {
      const labelId = n.label ? nextElementId("ilet") : null;
      const bound = [...(labelId ? [{ id: labelId, type: "text" }] : []), ...(boundByNode.get(n.newId) ?? [])];
      nodeOut.push(
        freshElement(
          n.src,
          {
            id: n.newId,
            x,
            y,
            width: n.w,
            height: n.h,
            angle: 0,
            roughness: 0,
            strokeWidth: 2,
            roundness: n.src.type === "rectangle" ? { type: 3 } : n.src.roundness ?? null,
            boundElements: bound.length ? bound : null,
          },
          groupMap,
        ),
      );
      if (n.label && labelId) {
        idMap.set(n.label.id, labelId);
        labelOut.push(
          freshElement(
            n.label,
            {
              id: labelId,
              x: Math.round(n.cx - n.labelW / 2),
              y: Math.round(n.cy - n.labelH / 2),
              width: n.labelW,
              height: n.labelH,
              text: n.wrapped,
              originalText: n.text,
              fontSize: n.fontSize,
              fontFamily: UNSYS_CANVAS_FONT_FAMILY,
              textAlign: "center",
              verticalAlign: "middle",
              containerId: n.newId,
              autoResize: !n.didWrap,
              lineHeight: DEFAULT_LINE_HEIGHT,
              angle: 0,
              boundElements: null,
            },
            groupMap,
          ),
        );
      }
    } else {
      nodeOut.push(
        freshElement(
          n.src,
          {
            id: n.newId,
            x: Math.round(n.src.x + (n.cx - n.w / 2 - n.ox)),
            y: Math.round(n.src.y + (n.cy - n.h / 2 - n.oy)),
            boundElements: boundByNode.get(n.newId) ?? null,
          },
          groupMap,
        ),
      );
    }
  }
  out.push(...nodeOut, ...labelOut, ...arrowOut);

  let lead: Node | null = null;
  for (const n of nodes) {
    if (!lead || n.cx - n.w / 2 < lead.cx - lead.w / 2 - 1 || (Math.abs(n.cx - n.w / 2 - (lead.cx - lead.w / 2)) <= 1 && n.cy < lead.cy)) {
      lead = n;
    }
  }
  // The link arrow leaves the mark at the right edge of the selection that sits
  // closest to the height where the result starts, so it runs level, not across text.
  let host: Node | null = null;
  if (nodes.length) {
    const maxRight = Math.max(...nodes.map((n) => n.ox + n.ow));
    const srcTop = Math.min(...nodes.map((n) => n.oy));
    const resTop = Math.min(...nodes.map((n) => n.cy - n.h / 2));
    const leadRel = lead ? lead.cy - resTop : 0;
    let best = Infinity;
    for (const n of nodes) {
      const score = 0.5 * (maxRight - (n.ox + n.ow)) + Math.abs(n.oy + n.oh / 2 - srcTop - leadRel);
      if (score < best) {
        best = score;
        host = n;
      }
    }
  }
  return { elements: out, leadId: lead?.newId ?? null, hostId: host?.src.id ?? null, idMap };
}
