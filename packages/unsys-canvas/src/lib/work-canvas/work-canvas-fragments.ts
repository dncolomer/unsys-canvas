/**
 * Fragments: replies placed in pieces, and parts of a piece pulled out.
 *
 * Layer 1 (pieces): a long command reply is split into one element per
 * paragraph, list item, or display-math line. The pieces share the reply's
 * group, so a click still selects the whole reply; double-click into the
 * group (or Ctrl/Cmd-click) picks one piece and Alt-drag copies it. Each
 * piece keeps its source text (LaTeX included) in customData.
 *
 * Layer 2 (drag out): highlighted text in the text editor can be dragged
 * onto the board, and top-level terms of rendered LaTeX can be pulled out
 * from the right-click menu. Both create a new text element with a faint
 * dashed link back to the source. The source element is never changed.
 */
import {
  DEFAULT_FONT_SIZE,
  UNSYS_CANVAS_STROKE_COLOR,
  UNSYS_CANVAS_TEXT_BOX_WIDTH,
  convertToExcalidrawElements,
  type UnsysCanvasElement,
} from "@/lib/work-canvas/work-canvas-scene";
import { unsysCanvasLatexParts, unsysCanvasTextHasLatex } from "@/lib/work-canvas/work-canvas-latex";

/** customData key on each piece (body rectangle and its bound text). */
export const UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY = "unsysCanvasPiece";
/** customData key on a dragged-out / pulled-out fragment. */
export const UNSYS_CANVAS_FRAGMENT_CUSTOM_DATA_KEY = "unsysCanvasFragment";
/** customData key on the faint link arrow from a fragment's source. */
export const UNSYS_CANVAS_FRAGMENT_LINK_CUSTOM_DATA_KEY = "unsysCanvasFragmentLink";
/** DataTransfer type set when text is dragged out of the board's text editor. */
export const UNSYS_CANVAS_FRAGMENT_MIME = "application/x-unsys-canvas-fragment";

/** Cheat-sheet rows for pieces and fragments. */
export const UNSYS_CANVAS_FRAGMENT_HINTS = [
  {
    id: "piece",
    label: "Pick a piece",
    keys: "Double-click / Ctrl-click",
    hint: "Long replies are placed in pieces. Double-click into a reply (or Ctrl/Cmd-click) to pick one paragraph, list item or equation.",
  },
  {
    id: "copy",
    label: "Copy a piece",
    keys: "Alt-drag",
    hint: "Alt-drag a picked piece to copy it out of the reply. The copy keeps its text and LaTeX.",
  },
  {
    id: "drag-out",
    label: "Drag out text",
    keys: "Edit, highlight, drag",
    hint: "Double-click a text to edit it, highlight part of it and drag that onto the board. The original stays as it is.",
  },
  {
    id: "term",
    label: "Pull out term",
    keys: "Right-click",
    hint: "Right-click a piece with math and choose a term to place it next to the equation.",
  },
] as const;

/** Replies shorter than this stay one element. */
export const UNSYS_CANVAS_PIECE_MIN_CHARS = 140;
/** Past this many pieces the tail is merged into the last piece. */
export const UNSYS_CANVAS_PIECE_MAX = 16;

export type UnsysCanvasPieceData = {
  /** Source text of this piece, LaTeX delimiters included. */
  source: string;
  index: number;
  count: number;
  /** Id of the element this piece data was written for; a copy has another id. */
  origin: string;
  /** Set on a copy pulled out of a reply: the piece it was copied from. */
  copiedFrom?: string;
};

export type UnsysCanvasFragmentKind = "text" | "latex";

export type UnsysCanvasFragmentData = {
  sourceElementId: string;
  kind: UnsysCanvasFragmentKind;
};

export type UnsysCanvasFragmentExtractEvent = {
  sourceElementId: string;
  newElementId: string;
  kind: UnsysCanvasFragmentKind;
  length: number;
  via: "drag" | "term" | "piece-copy";
};

// ---------------------------------------------------------------------------
// Layer 1: splitting a reply into pieces
// ---------------------------------------------------------------------------

type Segment = { kind: "prose" | "display"; value: string };

/** Cut out `$$…$$` and `\[…\]` blocks so splitting never lands inside one. */
function displaySegments(text: string): Segment[] {
  const out: Segment[] = [];
  let prose = "";
  let i = 0;
  while (i < text.length) {
    const open = text.startsWith("$$", i) ? "$$" : text.startsWith("\\[", i) ? "\\[" : null;
    if (open) {
      const close = open === "$$" ? "$$" : "\\]";
      const end = text.indexOf(close, i + 2);
      if (end > i + 2) {
        if (prose) out.push({ kind: "prose", value: prose });
        prose = "";
        out.push({ kind: "display", value: text.slice(i, end + 2) });
        i = end + 2;
        continue;
      }
    }
    prose += text[i];
    i += 1;
  }
  if (prose) out.push({ kind: "prose", value: prose });
  return out;
}

const LIST_ITEM = /^\s*(?:[-*•]|\d+[.)])\s+/;
const MATH_LINE = /^\s*(?:\$\$[\s\S]+\$\$|\$[^$]+\$|\\\[[\s\S]+\\\]|\\\([\s\S]+\\\))\s*[.,;]?\s*$/;

function paragraphPieces(paragraph: string): string[] {
  const lines = paragraph.split("\n").filter((line) => line.trim());
  if (lines.length <= 1) return lines.map((line) => line.trim());
  if (lines.every((line) => MATH_LINE.test(line))) return lines.map((line) => line.trim());
  if (!lines.some((line) => LIST_ITEM.test(line))) return [lines.join("\n").trim()];
  const out: string[] = [];
  let current = "";
  for (const line of lines) {
    if (LIST_ITEM.test(line) || MATH_LINE.test(line)) {
      if (current.trim()) out.push(current.trim());
      current = line;
      continue;
    }
    current = current ? `${current}\n${line}` : line;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/**
 * Split a reply into pieces: one per paragraph, list item, display-math
 * block, or line of a math-only paragraph. Short replies, and replies that
 * would yield a single piece, come back as one piece.
 */
export function unsysCanvasReplyPieces(
  text: string | null | undefined,
  options?: { minChars?: number; maxPieces?: number },
): string[] {
  const source = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!source) return [];
  const minChars = options?.minChars ?? UNSYS_CANVAS_PIECE_MIN_CHARS;
  const maxPieces = Math.max(2, options?.maxPieces ?? UNSYS_CANVAS_PIECE_MAX);
  if (source.length < minChars) return [source];
  const pieces: string[] = [];
  for (const segment of displaySegments(source)) {
    if (segment.kind === "display") {
      pieces.push(segment.value.trim());
      continue;
    }
    for (const paragraph of segment.value.split(/\n[ \t]*\n/)) {
      if (!paragraph.trim()) continue;
      pieces.push(...paragraphPieces(paragraph));
    }
  }
  const clean = pieces.filter((piece) => piece.trim());
  if (clean.length < 2) return [source];
  if (clean.length > maxPieces) {
    const head = clean.slice(0, maxPieces - 1);
    head.push(clean.slice(maxPieces - 1).join("\n\n"));
    return head;
  }
  return clean;
}

export function unsysCanvasPieceData(
  el: Pick<UnsysCanvasElement, "customData"> | null | undefined,
): UnsysCanvasPieceData | null {
  const raw = el?.customData?.[UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY];
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.source !== "string" || typeof rec.origin !== "string") return null;
  return {
    source: rec.source,
    index: Number(rec.index) || 0,
    count: Number(rec.count) || 0,
    origin: rec.origin,
    ...(typeof rec.copiedFrom === "string" ? { copiedFrom: rec.copiedFrom } : {}),
  };
}

/**
 * After an Alt-drag (or Ctrl+D) inside a reply, Excalidraw keeps the copy in
 * the reply's group. Find piece copies, take them out of every group they
 * share with the piece they came from, and re-key their piece data.
 * Returns null when nothing changed.
 */
export function unsysCanvasDetachCopiedPieces(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): { elements: UnsysCanvasElement[]; events: UnsysCanvasFragmentExtractEvent[] } | null {
  const live = elements ?? [];
  const byId = new Map(live.map((el) => [el.id, el]));
  let changed = false;
  const events: UnsysCanvasFragmentExtractEvent[] = [];
  const next = live.map((el) => {
    if (!el || el.isDeleted) return el;
    const piece = unsysCanvasPieceData(el);
    if (!piece || piece.origin === el.id) return el;
    const original = byId.get(piece.origin);
    const sharedGroups = new Set(
      original && !original.isDeleted && Array.isArray(original.groupIds) ? original.groupIds : [],
    );
    const groupIds = Array.isArray(el.groupIds) ? el.groupIds : [];
    const kept = groupIds.filter((id) => !sharedGroups.has(id));
    const pulledOut = kept.length !== groupIds.length;
    changed = true;
    if (pulledOut && el.type !== "text") {
      events.push({
        sourceElementId: piece.origin,
        newElementId: el.id,
        kind: unsysCanvasTextHasLatex(piece.source) ? "latex" : "text",
        length: piece.source.length,
        via: "piece-copy",
      });
    }
    return {
      ...el,
      groupIds: kept,
      version: (Number(el.version) || 1) + 1,
      customData: {
        ...(el.customData ?? {}),
        [UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY]: {
          ...piece,
          origin: el.id,
          ...(pulledOut ? { copiedFrom: piece.origin } : {}),
        },
      },
    } as UnsysCanvasElement;
  });
  return changed ? { elements: next, events } : null;
}

// ---------------------------------------------------------------------------
// Layer 2: geometry
// ---------------------------------------------------------------------------

export type UnsysCanvasViewportState = {
  scrollX?: number | null;
  scrollY?: number | null;
  zoom?: { value?: number } | number | null;
  offsetLeft?: number | null;
  offsetTop?: number | null;
};

function zoomOf(view: UnsysCanvasViewportState | null | undefined): number {
  const raw = view?.zoom;
  const value = raw && typeof raw === "object" ? Number(raw.value) : Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

export type UnsysCanvasClientHostRect = {
  left?: number;
  top?: number;
};

/** Viewport (client) point → scene point, same math as Excalidraw. */
export function unsysCanvasClientToScene(
  point: { clientX: number; clientY: number },
  view: UnsysCanvasViewportState | null | undefined,
  hostRect?: UnsysCanvasClientHostRect | null,
): { x: number; y: number } {
  const zoom = zoomOf(view);
  const offsetLeft =
    hostRect && Number.isFinite(Number(hostRect.left))
      ? Number(hostRect.left)
      : Number(view?.offsetLeft) || 0;
  const offsetTop =
    hostRect && Number.isFinite(Number(hostRect.top))
      ? Number(hostRect.top)
      : Number(view?.offsetTop) || 0;
  return {
    x: (point.clientX - offsetLeft) / zoom - (Number(view?.scrollX) || 0),
    y: (point.clientY - offsetTop) / zoom - (Number(view?.scrollY) || 0),
  };
}

type Box = { x: number; y: number; width: number; height: number };

function boxOf(el: Pick<UnsysCanvasElement, "x" | "y" | "width" | "height">): Box {
  return {
    x: Number(el.x) || 0,
    y: Number(el.y) || 0,
    width: Math.max(1, Math.abs(Number(el.width) || 0)),
    height: Math.max(1, Math.abs(Number(el.height) || 0)),
  };
}

/** Where the ray from a box's center toward `target` leaves the box. */
export function unsysCanvasBoxEdgePoint(box: Box, target: { x: number; y: number }): { x: number; y: number } {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const sx = dx === 0 ? Infinity : box.width / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : box.height / 2 / Math.abs(dy);
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}

function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Element a fragment links back to: a bound text's container, else itself. */
export function unsysCanvasFragmentHost(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  source: UnsysCanvasElement,
): UnsysCanvasElement {
  const containerId = typeof source.containerId === "string" ? source.containerId : "";
  if (!containerId) return source;
  return (elements ?? []).find((el) => el.id === containerId && !el.isDeleted) ?? source;
}

/** Snug text width for a fragment: its longest line, capped at the note width. */
export function unsysCanvasFragmentWidth(text: string, fontSize = DEFAULT_FONT_SIZE): number {
  const charW = Math.max(6, fontSize * 0.55);
  const longest = Math.max(1, ...String(text || "").split("\n").map((line) => line.trim().length));
  return Math.min(UNSYS_CANVAS_TEXT_BOX_WIDTH, Math.max(charW * 12, Math.ceil((longest + 1) * charW)));
}

export function unsysCanvasFragmentKind(text: string): UnsysCanvasFragmentKind {
  return unsysCanvasTextHasLatex(text) ? "latex" : "text";
}

/**
 * New text element holding `text` with its top-left at `at`, plus a faint
 * dashed arrow from the source host's edge to the fragment. The link is
 * omitted when the two overlap. The source is not modified.
 */
export function buildUnsysCanvasFragment(input: {
  source: UnsysCanvasElement;
  host?: UnsysCanvasElement | null;
  text: string;
  at: { x: number; y: number };
  via?: UnsysCanvasFragmentExtractEvent["via"];
}): {
  elements: UnsysCanvasElement[];
  fragment: UnsysCanvasElement;
  link: UnsysCanvasElement | null;
  event: UnsysCanvasFragmentExtractEvent;
} | null {
  const text = String(input.text || "").trim();
  if (!text) return null;
  const kind = unsysCanvasFragmentKind(text);
  const host = input.host ?? input.source;
  const fontSize = Number(input.source.fontSize) || DEFAULT_FONT_SIZE;
  const strokeColor =
    typeof input.source.strokeColor === "string" && input.source.strokeColor
      ? input.source.strokeColor
      : UNSYS_CANVAS_STROKE_COLOR;
  const fragment = convertToExcalidrawElements([
    {
      type: "text",
      text,
      x: Math.round(input.at.x),
      y: Math.round(input.at.y),
      width: unsysCanvasFragmentWidth(text, fontSize),
      fontSize,
      strokeColor,
      autoResize: false,
      customData: {
        [UNSYS_CANVAS_FRAGMENT_CUSTOM_DATA_KEY]: {
          sourceElementId: input.source.id,
          kind,
        } satisfies UnsysCanvasFragmentData,
      },
    },
  ])[0]!;
  const from = boxOf(host);
  const to = boxOf(fragment);
  let link: UnsysCanvasElement | null = null;
  if (!boxesOverlap(from, to)) {
    const start = unsysCanvasBoxEdgePoint(from, { x: to.x + to.width / 2, y: to.y + to.height / 2 });
    const end = unsysCanvasBoxEdgePoint(to, { x: from.x + from.width / 2, y: from.y + from.height / 2 });
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    link = convertToExcalidrawElements([
      {
        type: "arrow",
        x: start.x,
        y: start.y,
        width: Math.abs(dx),
        height: Math.abs(dy),
        points: [
          [0, 0],
          [dx, dy],
        ],
        strokeColor,
        strokeStyle: "dashed",
        strokeWidth: 1,
        roughness: 0,
        opacity: 40,
        endArrowhead: "arrow",
        customData: {
          [UNSYS_CANVAS_FRAGMENT_LINK_CUSTOM_DATA_KEY]: {
            sourceElementId: input.source.id,
            fragmentId: fragment.id,
          },
        },
      },
    ])[0]!;
  }
  return {
    elements: link ? [fragment, link] : [fragment],
    fragment,
    link,
    event: {
      sourceElementId: input.source.id,
      newElementId: fragment.id,
      kind,
      length: text.length,
      via: input.via ?? "drag",
    },
  };
}

// ---------------------------------------------------------------------------
// Layer 2: top-level LaTeX terms
// ---------------------------------------------------------------------------

const RELATIONS = new Set([
  "=",
  "<",
  ">",
  "\\le",
  "\\leq",
  "\\ge",
  "\\geq",
  "\\ne",
  "\\neq",
  "\\approx",
  "\\equiv",
  "\\sim",
  "\\simeq",
  "\\to",
  "\\rightarrow",
  "\\Rightarrow",
  "\\implies",
  "\\iff",
  "\\Leftrightarrow",
  "\\\\",
  "&",
]);
const ADDITIVE = new Set(["+", "-", "\\pm", "\\mp"]);
const OPENERS = new Set(["{", "(", "[", "\\{", "\\langle", "\\lvert", "\\lVert"]);
const CLOSERS = new Set(["}", ")", "]", "\\}", "\\rangle", "\\rvert", "\\rVert"]);

function latexTokens(tex: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < tex.length) {
    const ch = tex[i]!;
    if (ch === "\\") {
      const word = /^\\[a-zA-Z]+/.exec(tex.slice(i));
      const token = word ? word[0] : tex.slice(i, i + 2);
      out.push(token);
      i += token.length;
      continue;
    }
    out.push(ch);
    i += 1;
  }
  return out;
}

/**
 * Top-level pieces of one formula: each side of a relation (`=`, `<`,
 * `\le`, …) and each additive term of a side, never splitting inside
 * braces, brackets or `\left…\right`. Subtraction keeps its sign.
 */
export function unsysCanvasLatexTopLevelTerms(tex: string | null | undefined): string[] {
  const source = String(tex || "").trim();
  if (!source) return [];
  const tokens = latexTokens(source);
  const sides: string[][] = [[]];
  const sideText: string[] = [""];
  let term = "";
  let depth = 0;
  let prev = "";
  const pushTerm = () => {
    const clean = term.trim().replace(/^-\s+/, "-");
    if (clean) sides[sides.length - 1]!.push(clean);
    term = "";
  };
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    if (token === "\\left" || token === "\\right") {
      depth += token === "\\left" ? 1 : -1;
      const next = tokens[i + 1] ?? "";
      term += token + next;
      sideText[sideText.length - 1] += token + next;
      i += 1;
      prev = next;
      continue;
    }
    if (OPENERS.has(token)) depth += 1;
    else if (CLOSERS.has(token)) depth = Math.max(0, depth - 1);
    if (depth === 0 && RELATIONS.has(token)) {
      pushTerm();
      sides.push([]);
      sideText.push("");
      prev = token;
      continue;
    }
    sideText[sideText.length - 1] += token;
    const isSpace = /^\s+$/.test(token);
    const binary =
      prev !== "" &&
      !RELATIONS.has(prev) &&
      !ADDITIVE.has(prev) &&
      prev !== "^" &&
      prev !== "_" &&
      !OPENERS.has(prev);
    if (depth === 0 && ADDITIVE.has(token) && binary && term.trim()) {
      pushTerm();
      if (token !== "+") term = token === "-" ? "-" : `${token} `;
      prev = token;
      continue;
    }
    term += token;
    if (!isSpace) prev = token;
  }
  pushTerm();
  const usable = sides.filter((side) => side.length);
  const usableText = sideText.map((value) => value.trim()).filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>([source.replace(/\s+/g, " ")]);
  const add = (value: string) => {
    const clean = value.trim();
    const key = clean.replace(/\s+/g, " ");
    if (!clean || seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };
  if (usableText.length > 1) {
    for (const side of usableText) add(side);
  }
  for (const side of usable) {
    if (side.length > 1) for (const piece of side) add(piece);
  }
  return out;
}

export type UnsysCanvasLatexTermEntry = {
  id: string;
  tex: string;
  display: boolean;
  label: string;
};

/**
 * Pull-out-able terms for a board string: every math span's top-level terms,
 * plus whole spans when the text has prose or more than one span.
 */
export function unsysCanvasLatexTermsForText(
  source: string | null | undefined,
  max = 10,
): UnsysCanvasLatexTermEntry[] {
  const parts = unsysCanvasLatexParts(String(source || ""));
  const math = parts.filter(
    (part): part is { kind: "math"; value: string; display: boolean } => part.kind === "math",
  );
  if (!math.length) return [];
  const hasProse = parts.some((part) => part.kind === "text" && part.value.trim());
  const entries: UnsysCanvasLatexTermEntry[] = [];
  const seen = new Set<string>();
  const add = (tex: string, display: boolean) => {
    const key = tex.replace(/\s+/g, " ").trim();
    if (!key || seen.has(key) || entries.length >= max) return;
    seen.add(key);
    entries.push({
      id: `term-${entries.length}`,
      tex: tex.trim(),
      display,
      label: key.length > 32 ? `${key.slice(0, 31)}…` : key,
    });
  };
  for (const part of math) {
    if (hasProse || math.length > 1) add(part.value, part.display);
    for (const term of unsysCanvasLatexTopLevelTerms(part.value)) add(term, part.display);
  }
  return entries;
}

/** Board source for a pulled-out term: wrapped in its delimiters so it renders. */
export function unsysCanvasLatexTermSource(entry: Pick<UnsysCanvasLatexTermEntry, "tex" | "display">): string {
  return entry.display ? `$$${entry.tex}$$` : `$${entry.tex}$`;
}

/**
 * The single text a right-click "Pull out term" acts on: one selected text
 * element, or one selected container with bound text. Null otherwise.
 */
export function unsysCanvasTermSourceFromSelection(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  selectedIds: Record<string, boolean> | null | undefined,
): UnsysCanvasElement | null {
  const live = (elements ?? []).filter((el) => el && !el.isDeleted);
  const byId = new Map(live.map((el) => [el.id, el]));
  const ids = Object.entries(selectedIds ?? {})
    .filter(([, on]) => on)
    .map(([id]) => id);
  const texts = new Map<string, UnsysCanvasElement>();
  for (const id of ids) {
    const el = byId.get(id);
    if (!el) continue;
    if (el.type === "text") {
      texts.set(el.id, el);
      continue;
    }
    const bound = Array.isArray(el.boundElements)
      ? (el.boundElements as { type?: string; id?: string }[]).find((item) => item?.type === "text")
      : null;
    const text = bound?.id ? byId.get(bound.id) : undefined;
    if (text) texts.set(text.id, text);
    else return null;
  }
  if (texts.size !== 1) return null;
  return [...texts.values()][0] ?? null;
}
