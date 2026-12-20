import { describe, expect, it } from "vitest";
import { convertToExcalidrawElements } from "@/lib/work-canvas/work-canvas";
import { sanitizeSceneData } from "@/components/excalidraw-canvas/sanitize-scene";
import { readExcalidrawSurface, readRepo } from "./helpers/surface-source";
import {
  UNSYS_CANVAS_LATEX_SOURCE_OPACITY_KEY,
  UNSYS_CANVAS_LIVE_VIEW_BACKGROUND,
  unsysCanvasHideLatexSourceGlyphs,
  unsysCanvasLatexHtml,
  unsysCanvasLatexParts,
  unsysCanvasLatexTargets,
  unsysCanvasPersistedViewBackground,
  unsysCanvasRestoreLatexSourceGlyphs,
  unsysCanvasWithLiveTransparentFill,
} from "@/lib/work-canvas/work-canvas-latex";

function latexText(id: string, text: string, opacity = 100) {
  const el = convertToExcalidrawElements([{ type: "text", text, x: 40, y: 40 }])[0]!;
  el.id = id;
  el.opacity = opacity;
  el.originalText = text;
  return el;
}

describe("work-canvas latex overlay", () => {
  it("renders delimited numbers and slash fractions as KaTeX", () => {
    for (const source of ["$0$", "$1$", "$1/2$"]) {
      const html = unsysCanvasLatexHtml(source);
      expect(html).toContain("katex");
      expect(html.toLowerCase()).not.toContain(source.toLowerCase());
    }
    const parts = unsysCanvasLatexParts("$0$ $1$ $1/2$");
    expect(parts.filter((part) => part.kind === "math").map((part) => part.value)).toEqual([
      "0",
      "1",
      "1/2",
    ]);
  });

  it("keeps $1$ paired so later $s=1$ does not leak dollar signs", () => {
    const source = '"$1$, when $s=1$"';
    const parts = unsysCanvasLatexParts(source);
    const math = parts.filter((part) => part.kind === "math");
    expect(math.map((part) => part.value)).toEqual(["1", "s=1"]);
    const html = unsysCanvasLatexHtml(source);
    expect(html).toContain("katex");
    expect(html).not.toMatch(/\$1\$/);
    expect(html).not.toMatch(/\$s=1\$/);
  });

  it("renders inline math as KaTeX html", () => {
    const html = unsysCanvasLatexHtml("$E=mc^2$");
    expect(html).toContain("katex");
    expect(html).toContain("mord mathnormal");
    expect(html).toContain(">E<");
    expect(html).toContain(">2<");
    expect(html.toLowerCase()).not.toContain("$e=mc^2$");
  });

  it("hides source glyphs while the overlay is up and restores them for persist", () => {
    const source = latexText("math-1", "$E=mc^2$", 100);
    const targets = unsysCanvasLatexTargets([source]);
    expect(targets).toHaveLength(1);
    const hidden = unsysCanvasHideLatexSourceGlyphs([source], targets.map((item) => item.id));
    expect(hidden).not.toBeNull();
    expect(hidden![0]!.opacity).toBe(0);
    expect(hidden![0]!.customData?.[UNSYS_CANVAS_LATEX_SOURCE_OPACITY_KEY]).toBe(100);
    expect(unsysCanvasHideLatexSourceGlyphs(hidden, targets.map((item) => item.id))).toBeNull();

    const restored = unsysCanvasRestoreLatexSourceGlyphs(hidden);
    expect(restored[0]!.opacity).toBe(100);
    expect(restored[0]!.customData?.[UNSYS_CANVAS_LATEX_SOURCE_OPACITY_KEY]).toBeUndefined();

    const persisted = sanitizeSceneData({
      elements: hidden!,
      appState: { viewBackgroundColor: UNSYS_CANVAS_LIVE_VIEW_BACKGROUND },
      files: {},
    });
    expect(persisted.elements[0]!.opacity).toBe(100);
    expect(persisted.elements[0]!.customData?.[UNSYS_CANVAS_LATEX_SOURCE_OPACITY_KEY]).toBeUndefined();
  });

  it("keeps a stored board fill when the live canvas is transparent", () => {
    expect(
      unsysCanvasPersistedViewBackground({ viewBackgroundColor: "transparent" }, "#0a0a0a"),
    ).toBe("#0a0a0a");
    expect(
      unsysCanvasPersistedViewBackground({ viewBackgroundColor: "#f5f5f5" }, "#0a0a0a"),
    ).toBe("#f5f5f5");
    expect(unsysCanvasWithLiveTransparentFill({ appState: { viewBackgroundColor: "#f5f5f5" } }).appState.viewBackgroundColor).toBe(
      "transparent",
    );
  });

  it("portals KaTeX under Excalidraw canvases with a transparent overlay", () => {
    const surface = readExcalidrawSurface();
    expect(surface).toContain("createPortal");
    expect(surface).toContain("data-unsys-canvas-canvas-latex-root");
    expect(surface).toContain("UNSYS_CANVAS_LIVE_VIEW_BACKGROUND");
    expect(surface).toContain("unsysCanvasHideLatexSourceGlyphs");
    expect(surface).toContain("unsysCanvasRestoreLatexSourceGlyphs");
    const css = readRepo("styles/excalidraw-theme.css");
    expect(css).toContain("z-index: 0");
    expect(css).toContain("background: transparent");
    expect(css).not.toContain("background: #f4f4f5");
    expect(css).not.toContain("z-[18]");
  });
});
