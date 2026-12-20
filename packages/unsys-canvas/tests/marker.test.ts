import { describe, expect, it } from "vitest";
import { convertToExcalidrawElements } from "@/lib/work-canvas/work-canvas";
import {
  UNSYS_CANVAS_MARKER_BOUNDS_TYPE,
  unsysCanvasCommandElementsFromMarker,
  unsysCanvasMarkerAirbrushStamps,
  unsysCanvasMarkerContext,
  unsysCanvasMarkerSmoothPathD,
  unsysCanvasMarkerTextExcerpt,
  unsysCanvasTextWordBoxes,
  type UnsysCanvasMarkerStroke,
} from "@/lib/work-canvas/work-canvas-marker";
import {
  unsysCanvasCommandDraft,
  unsysCanvasCommandsFor,
  unsysCanvasSearchEntries,
} from "@/lib/work-canvas/work-canvas";
import { readExcalidrawSurface, readRepo } from "./helpers/surface-source";

function stroke(id: string, points: Array<{ x: number; y: number }>, radius = 12): UnsysCanvasMarkerStroke {
  return { id, points, radius };
}

function textNote(input: {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize?: number;
  lineHeight?: number;
}) {
  const el = convertToExcalidrawElements([
    { type: "text", text: input.text, x: input.x, y: input.y },
  ])[0]!;
  el.id = input.id;
  el.width = input.width;
  el.fontSize = input.fontSize ?? 20;
  el.lineHeight = input.lineHeight ?? 1.25;
  el.height = (el.fontSize as number) * (el.lineHeight as number) * input.text.split("\n").length;
  el.originalText = input.text;
  el.text = input.text;
  return el;
}

describe("marker word extraction", () => {
  it("extracts a few highlighted words inside a multi-line paragraph, not the whole block", () => {
    const paragraph = textNote({
      id: "p1",
      text: "The quick brown fox\njumps over the lazy dog\nand then some extra",
      x: 0,
      y: 0,
      width: 520,
      fontSize: 20,
      lineHeight: 1.25,
    });
    const boxes = unsysCanvasTextWordBoxes(paragraph);
    const brown = boxes.find((box) => box.text === "brown");
    const fox = boxes.find((box) => box.text === "fox");
    const lazy = boxes.find((box) => box.text === "lazy");
    expect(brown).toBeTruthy();
    expect(fox).toBeTruthy();
    expect(lazy).toBeTruthy();
    const mark = stroke("s1", [
      { x: brown!.rect.minX + 2, y: (brown!.rect.minY + brown!.rect.maxY) / 2 },
      { x: fox!.rect.maxX - 2, y: (fox!.rect.minY + fox!.rect.maxY) / 2 },
    ]);
    const excerpt = unsysCanvasMarkerTextExcerpt(paragraph, [mark]);
    expect(excerpt).toBe("brown fox");
    expect(excerpt).not.toMatch(/jumps/);
    expect(excerpt).not.toMatch(/lazy/);
    expect(excerpt).not.toBe(paragraph.text);
  });

  it("includes a short note in full when the stroke covers most of it", () => {
    const note = textNote({
      id: "n1",
      text: "Hi there",
      x: 10,
      y: 10,
      width: 200,
    });
    const mark = stroke("s1", [
      { x: 8, y: 18 },
      { x: 180, y: 18 },
    ], 20);
    expect(unsysCanvasMarkerTextExcerpt(note, [mark])).toBe("Hi there");
  });
});

describe("marker regions and bounds", () => {
  it("keeps separate marks across scattered board regions", () => {
    const left = textNote({
      id: "left",
      text: "west shore",
      x: 0,
      y: 0,
      width: 240,
    });
    const right = textNote({
      id: "right",
      text: "east harbor",
      x: 800,
      y: 400,
      width: 240,
    });
    const ignored = textNote({
      id: "mid",
      text: "unmarked valley",
      x: 400,
      y: 200,
      width: 240,
    });
    const west = unsysCanvasTextWordBoxes(left).find((box) => box.text === "west")!;
    const east = unsysCanvasTextWordBoxes(right).find((box) => box.text === "east")!;
    const strokes = [
      stroke("a", [
        { x: west.rect.minX, y: (west.rect.minY + west.rect.maxY) / 2 },
        { x: west.rect.maxX, y: (west.rect.minY + west.rect.maxY) / 2 },
      ]),
      stroke("b", [
        { x: east.rect.minX, y: (east.rect.minY + east.rect.maxY) / 2 },
        { x: east.rect.maxX, y: (east.rect.minY + east.rect.maxY) / 2 },
      ]),
    ];
    const ctx = unsysCanvasMarkerContext([left, right, ignored], strokes);
    expect(ctx.excerpts.join(" ")).toMatch(/west/);
    expect(ctx.excerpts.join(" ")).toMatch(/east/);
    expect(ctx.excerpts.join(" ")).not.toMatch(/valley/);
    expect(ctx.markedBounds).toBeTruthy();
    expect(ctx.markedBounds!.minX).toBeLessThan(50);
    expect(ctx.markedBounds!.maxX).toBeGreaterThan(800);
  });

  it("hits freedraw and shapes and reports markedBounds", () => {
    const [box, doodle, caption] = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 80, height: 40 },
      { type: "freedraw", x: 200, y: 0, points: [[0, 0], [40, 8], [70, 0]] },
      { type: "text", text: "label", x: 400, y: 0 },
    ]);
    const strokes = [
      stroke("shape", [
        { x: 10, y: 20 },
        { x: 70, y: 20 },
      ]),
      stroke("ink", [
        { x: 198, y: 4 },
        { x: 250, y: 4 },
      ]),
    ];
    const ctx = unsysCanvasMarkerContext([box!, doodle!, caption!], strokes);
    expect(ctx.elements.map((el) => el.id)).toEqual(expect.arrayContaining([box!.id, doodle!.id]));
    expect(ctx.elements.map((el) => el.id)).not.toContain(caption!.id);
    expect(ctx.markedBounds).toBeTruthy();
    expect(ctx.commandElements.some((el) => el.type === UNSYS_CANVAS_MARKER_BOUNDS_TYPE)).toBe(true);
  });
});

describe("marker command wiring", () => {
  it("prefers Marker context while strokes exist and falls back after Clear", () => {
    const marked = textNote({
      id: "m",
      text: "keep this phrase only maybe later after extra words appear here",
      x: 0,
      y: 0,
      width: 720,
    });
    const selected = textNote({
      id: "sel",
      text: "ordinary selection",
      x: 20,
      y: 80,
      width: 300,
    });
    const boxes = unsysCanvasTextWordBoxes(marked);
    const keep = boxes.find((box) => box.text === "keep")!;
    const phrase = boxes.find((box) => box.text === "phrase")!;
    const strokes = [
      stroke("s", [
        { x: keep.rect.minX + 1, y: (keep.rect.minY + keep.rect.maxY) / 2 },
        { x: phrase.rect.maxX - 1, y: (phrase.rect.minY + phrase.rect.maxY) / 2 },
      ]),
    ];
    const withMarker = unsysCanvasCommandElementsFromMarker([marked, selected], strokes, [selected]);
    const excerpted = withMarker.find((el) => el.id === "m");
    expect(excerpted?.text).toBe("keep this phrase");
    expect(excerpted?.text).not.toMatch(/maybe/);
    expect(withMarker.some((el) => el.id === "sel")).toBe(false);
    const cleared = unsysCanvasCommandElementsFromMarker([marked, selected], [], [selected]);
    expect(cleared.map((el) => el.id)).toEqual(["sel"]);
    expect(cleared[0]?.text).toBe("ordinary selection");
  });

  it("wires Marker into the toolbar, overlay, prompt Clear pill, and K shortcut", () => {
    const surface = readExcalidrawSurface();
    expect(surface).toContain("useWorkCanvasMarker");
    expect(surface).not.toContain("useWorkCanvasLasso");
    expect(surface).toContain("UnsysMarkerToolbarSlot");
    expect(surface).toContain("WorkCanvasMarkerLayer");
    expect(surface).toContain('key === "k"');
    expect(surface).toContain("onToggleMarker");
    expect(surface).toContain("onClearMarker");
    const hook = readRepo("components/excalidraw-canvas/use-work-canvas-marker.ts");
    expect(hook).not.toContain("commitScene");
    expect(hook).not.toContain("selectedElementIds");
    expect(hook).not.toContain("points.length < 2");
    const composer = readRepo("components/excalidraw-canvas/canvas-prompt-composer.tsx");
    expect(composer).toContain("data-unsys-canvas-marker-status");
    expect(composer).toContain("data-unsys-canvas-marker-clear");
    expect(composer).toContain("onClearMarker");
    expect(composer).toContain("data-unsys-canvas-prompt-chip-clear");
    const commands = readRepo("components/excalidraw-canvas/use-work-canvas-commands.ts");
    expect(commands).toContain("unsysCanvasCommandElementsFromMarker");
    expect(commands).toContain('action === "marker"');
    expect(commands).toContain('action === "clear-marker"');
    const guide = readRepo("components/session-view/session-guide-panel.tsx");
    expect(guide).toContain('command.id === "marker"');
    expect(guide).toContain('command.id === "clear-marker"');
    expect(guide).toContain("markerHasStrokes");
    const layer = readRepo("components/excalidraw-canvas/work-canvas-marker-layer.tsx");
    expect(layer).toContain("unsysCanvasMarkerSmoothPathD");
    expect(layer).toContain("unsysCanvasMarkerAirbrushStamps");
    expect(layer).toContain("<circle");
  });

  it("lists Marker and Clear marker in the command catalog, search, and slash drafts", () => {
    const catalog = unsysCanvasCommandsFor();
    const marker = catalog.find((row) => row.id === "marker");
    const clear = catalog.find((row) => row.id === "clear-marker");
    expect(marker?.label).toBe("Marker");
    expect(marker?.needsSelection).toBe(false);
    expect(clear?.label).toBe("Clear marker");
    expect(clear?.needsSelection).toBe(false);
    expect(catalog.findIndex((row) => row.id === "clear-marker")).toBe(
      catalog.findIndex((row) => row.id === "marker") + 1,
    );
    expect(unsysCanvasSearchEntries({ query: "marker" }).some((row) => row.commandId === "marker")).toBe(
      true,
    );
    expect(
      unsysCanvasSearchEntries({ query: "clear marker" }).some((row) => row.commandId === "clear-marker"),
    ).toBe(true);
    expect(unsysCanvasCommandDraft("/marker").exactId).toBe("marker");
    expect(unsysCanvasCommandDraft("/clearmarker").exactId).toBe("clear-marker");
  });
});

describe("marker airbrush path", () => {
  it("stamps a single click as one circle and never closes a stroke", () => {
    const one = unsysCanvasMarkerAirbrushStamps([{ x: 10, y: 12 }], 4);
    expect(one).toEqual([{ x: 10, y: 12 }]);
    const path = unsysCanvasMarkerSmoothPathD([{ x: 10, y: 12 }]);
    expect(path.startsWith("M")).toBe(true);
    expect(path.toLowerCase()).not.toContain("z");
    const drag = unsysCanvasMarkerSmoothPathD([
      { x: 0, y: 0 },
      { x: 8, y: 4 },
      { x: 20, y: 2 },
      { x: 30, y: 10 },
    ]);
    expect(drag).toContain("Q");
    expect(drag.toLowerCase()).not.toContain("z");
    const stamps = unsysCanvasMarkerAirbrushStamps(
      [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
      ],
      5,
    );
    expect(stamps.length).toBeGreaterThan(2);
    expect(stamps[0]).toEqual({ x: 0, y: 0 });
    expect(stamps[stamps.length - 1]).toEqual({ x: 20, y: 0 });
  });

  it("treats a one-point mark as a circular hit on a word", () => {
    const note = textNote({
      id: "tap",
      text: "alpha beta gamma",
      x: 0,
      y: 0,
      width: 420,
    });
    const boxes = unsysCanvasTextWordBoxes(note);
    const beta = boxes.find((box) => box.text === "beta")!;
    const tap = stroke("tap", [
      { x: (beta.rect.minX + beta.rect.maxX) / 2, y: (beta.rect.minY + beta.rect.maxY) / 2 },
    ]);
    expect(unsysCanvasMarkerTextExcerpt(note, [tap])).toBe("beta");
  });
});
