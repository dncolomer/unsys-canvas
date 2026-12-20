/**
 * Work-canvas LaTeX: Excalidraw text is plain glyphs, so `$...$` / `$$...$$`
 * is parsed here and rendered with KaTeX in an overlay.
 */
import katex from "katex";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_LATEX_OVERLAY = "unsys-canvas-latex";

/** Live Excalidraw fill. Host paints the board color so KaTeX under the canvases shows through. */
export const UNSYS_CANVAS_LIVE_VIEW_BACKGROUND = "transparent";

/** Original source-glyph opacity, stored only while the KaTeX overlay is hiding the text. */
export const UNSYS_CANVAS_LATEX_SOURCE_OPACITY_KEY = "ileLatexSourceOpacity";

export type UnsysCanvasLatexPart =
  | { kind: "text"; value: string }
  | { kind: "math"; value: string; display: boolean };

export type UnsysCanvasLatexTarget = {
  id: string;
  html: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
};

const htmlCache = new Map<string, string>();

/** Undo doubled backslashes models often emit (`\\\\frac` → `\\frac`). */
export function unsysCanvasUnescapeLatex(source: string): string {
  return String(source || "")
    .replace(/\\\\([a-zA-Z]+)/g, "\\$1")
    .replace(/\\\\\[/g, "\\[")
    .replace(/\\\\\]/g, "\\]")
    .replace(/\\\\\(/g, "\\(")
    .replace(/\\\\\)/g, "\\)");
}

/** True when `$...$` inner text should render as math, including `$0$` and `$1/2$`. */
export function unsysCanvasLooksLikeLatex(inner: string): boolean {
  const text = inner.trim();
  if (!text) return false;
  if (/^\$/.test(text)) return false;
  if (/[\\^_{}]/.test(text)) return true;
  const compact = text.replace(/\s+/g, "");
  if (/\s/.test(text) && !/[=<>+\-*/]/.test(compact)) return false;
  if (/^[A-Za-z][A-Za-z0-9]*$/.test(compact)) return true;
  if (/^[\d.,]+(?:\/[\d.,]+)?$/.test(compact)) return true;
  if (/^[A-Za-z0-9.,+\-*/=<>()]+$/.test(compact) && /[A-Za-z0-9]/.test(compact)) return true;
  return false;
}

function looksLikeLatex(inner: string): boolean {
  return unsysCanvasLooksLikeLatex(inner);
}

/** Nearest closing `$` that is not the start of `$$`. Never skip a later span. */
function nextInlineDollar(text: string, from: number): number {
  let i = from;
  while (i < text.length) {
    if (text[i] !== "$") {
      i += 1;
      continue;
    }
    if (text[i + 1] === "$") {
      i += 2;
      continue;
    }
    return i;
  }
  return -1;
}

function pushText(parts: UnsysCanvasLatexPart[], value: string) {
  if (!value) return;
  const last = parts[parts.length - 1];
  if (last?.kind === "text") {
    last.value += value;
    return;
  }
  parts.push({ kind: "text", value });
}

/** Split a board string into prose and math spans. */
export function unsysCanvasLatexParts(source: string): UnsysCanvasLatexPart[] {
  const text = unsysCanvasUnescapeLatex(source);
  const parts: UnsysCanvasLatexPart[] = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("$$", i)) {
      const end = text.indexOf("$$", i + 2);
      if (end >= 0) {
        const inner = text.slice(i + 2, end);
        if (looksLikeLatex(inner)) {
          parts.push({ kind: "math", value: inner.trim(), display: true });
          i = end + 2;
          continue;
        }
      }
    }
    if (text.startsWith("\\[", i)) {
      const end = text.indexOf("\\]", i + 2);
      if (end >= 0) {
        const inner = text.slice(i + 2, end);
        if (looksLikeLatex(inner)) {
          parts.push({ kind: "math", value: inner.trim(), display: true });
          i = end + 2;
          continue;
        }
      }
    }
    if (text.startsWith("\\(", i)) {
      const end = text.indexOf("\\)", i + 2);
      if (end >= 0) {
        const inner = text.slice(i + 2, end);
        if (looksLikeLatex(inner)) {
          parts.push({ kind: "math", value: inner.trim(), display: false });
          i = end + 2;
          continue;
        }
      }
    }
    if (text[i] === "$" && text[i + 1] !== "$") {
      const end = nextInlineDollar(text, i + 1);
      if (end > i + 1) {
        const inner = text.slice(i + 1, end);
        if (looksLikeLatex(inner)) {
          parts.push({ kind: "math", value: inner.trim(), display: false });
          i = end + 1;
          continue;
        }
      }
    }
    pushText(parts, text[i] ?? "");
    i += 1;
  }
  return parts;
}

export function unsysCanvasTextHasLatex(source: string): boolean {
  return unsysCanvasLatexParts(source).some((part) => part.kind === "math");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMath(tex: string, display: boolean): string {
  try {
    return katex.renderToString(tex, {
      throwOnError: false,
      displayMode: display,
      output: "html",
      strict: "ignore",
    });
  } catch {
    return escapeHtml(display ? `$$${tex}$$` : `$${tex}$`);
  }
}

/** KaTeX HTML for a board string. Empty when there is no math. */
export function unsysCanvasLatexHtml(source: string): string {
  const key = String(source || "");
  const cached = htmlCache.get(key);
  if (cached != null) return cached;
  const parts = unsysCanvasLatexParts(key);
  if (!parts.some((part) => part.kind === "math")) {
    htmlCache.set(key, "");
    return "";
  }
  const html = parts
    .map((part) => {
      if (part.kind === "text") {
        return escapeHtml(part.value).replace(/\r\n|\n|\r/g, "<br/>");
      }
      return renderMath(part.value, part.display);
    })
    .join("");
  if (htmlCache.size > 240) htmlCache.clear();
  htmlCache.set(key, html);
  return html;
}

function editingTextId(appState: { editingTextElement?: unknown; editingElement?: unknown } | null | undefined): string | null {
  const raw = appState?.editingTextElement ?? appState?.editingElement;
  if (!raw) return null;
  if (typeof raw === "string") return raw.trim() || null;
  if (typeof raw === "object" && "id" in raw) {
    const id = String((raw as { id?: unknown }).id || "").trim();
    return id || null;
  }
  return null;
}

export function unsysCanvasLatexTargets(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  appState?: { editingTextElement?: unknown; editingElement?: unknown } | null,
): UnsysCanvasLatexTarget[] {
  const editing = editingTextId(appState);
  const out: UnsysCanvasLatexTarget[] = [];
  for (const el of elements ?? []) {
    if (!el || el.isDeleted || el.type !== "text" || el.id === editing) continue;
    const source = String(el.originalText || el.text || "");
    const html = unsysCanvasLatexHtml(source);
    if (!html) continue;
    out.push({
      id: el.id,
      html,
      x: Number(el.x) || 0,
      y: Number(el.y) || 0,
      width: Math.max(8, Number(el.width) || 0),
      height: Math.max(8, Number(el.height) || 0),
      fontSize: Math.max(12, Number(el.fontSize) || 20),
    });
  }
  return out;
}

export function unsysCanvasLatexSignature(targets: readonly UnsysCanvasLatexTarget[]): string {
  return targets.map((item) => `${item.id}:${item.html.length}:${item.width}:${item.fontSize}`).join("|");
}

function readStoredSourceOpacity(el: UnsysCanvasElement): number | null {
  const raw = el.customData?.[UNSYS_CANVAS_LATEX_SOURCE_OPACITY_KEY];
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function withoutStoredSourceOpacity(
  customData: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!customData || !(UNSYS_CANVAS_LATEX_SOURCE_OPACITY_KEY in customData)) {
    return customData ?? null;
  }
  const next = { ...customData };
  delete next[UNSYS_CANVAS_LATEX_SOURCE_OPACITY_KEY];
  return Object.keys(next).length ? next : null;
}

/**
 * Hide source glyphs for text that has a KaTeX overlay (opacity 0). Restore
 * glyphs that are no longer overlaid. Returns null when the scene is unchanged.
 */
export function unsysCanvasHideLatexSourceGlyphs(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  overlayIds: Iterable<string>,
): UnsysCanvasElement[] | null {
  if (!elements?.length) return null;
  const hidden = overlayIds instanceof Set ? overlayIds : new Set(overlayIds);
  let changed = false;
  const next = elements.map((el) => {
    if (!el || el.isDeleted || el.type !== "text") return el;
    const shouldHide = hidden.has(el.id);
    const stored = readStoredSourceOpacity(el);
    if (shouldHide) {
      if (el.opacity === 0 && stored != null) return el;
      const original = stored ?? (el.opacity == null ? 100 : Number(el.opacity) || 0);
      changed = true;
      return {
        ...el,
        opacity: 0,
        customData: { ...(el.customData ?? {}), [UNSYS_CANVAS_LATEX_SOURCE_OPACITY_KEY]: original },
      };
    }
    if (stored == null) return el;
    changed = true;
    return {
      ...el,
      opacity: stored,
      customData: withoutStoredSourceOpacity(el.customData),
    };
  });
  return changed ? next : null;
}

/** Restore source-glyph opacity and drop the hide marker for persist/export. */
export function unsysCanvasRestoreLatexSourceGlyphs(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasElement[] {
  if (!elements?.length) return elements ? [...elements] : [];
  let changed = false;
  const next = elements.map((el) => {
    if (!el) return el;
    const stored = readStoredSourceOpacity(el);
    if (stored != null) {
      changed = true;
      return {
        ...el,
        opacity: stored,
        customData: withoutStoredSourceOpacity(el.customData),
      };
    }
    if (el.isDeleted || el.type !== "text" || el.opacity !== 0) return el;
    const source = String(el.originalText || el.text || "");
    if (!unsysCanvasTextHasLatex(source)) return el;
    changed = true;
    return { ...el, opacity: 100 };
  });
  return changed ? next : [...elements];
}

export function unsysCanvasPersistedViewBackground(
  appState: { viewBackgroundColor?: unknown } | null | undefined,
  fallback: string,
): string {
  const stored = String(appState?.viewBackgroundColor || "").trim();
  if (!stored || stored === UNSYS_CANVAS_LIVE_VIEW_BACKGROUND) return fallback;
  return stored;
}

export function unsysCanvasWithLiveTransparentFill<T extends { appState?: Record<string, unknown> }>(
  scene: T,
): T {
  return {
    ...scene,
    appState: {
      ...(scene.appState ?? {}),
      viewBackgroundColor: UNSYS_CANVAS_LIVE_VIEW_BACKGROUND,
    },
  };
}
