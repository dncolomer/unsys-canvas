import { describe, expect, it } from "vitest";
import {
  applyUnsysCanvasTurnToWorkCanvas,
  convertToExcalidrawElements,
  emptyUnsysCanvasScene,
  separateUnsysCanvasGroupOverlaps,
  type UnsysCanvasElement,
} from "@/lib/work-canvas/work-canvas";
import { BOARD_INSTRUCTION_NOTE_KEY } from "@/lib/work-canvas/work-canvas-scene";
import {
  UNSYS_CANVAS_FRAGMENT_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_FRAGMENT_LINK_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY,
  buildUnsysCanvasFragment,
  unsysCanvasBoxEdgePoint,
  unsysCanvasClientToScene,
  unsysCanvasDetachCopiedPieces,
  unsysCanvasLatexTermSource,
  unsysCanvasLatexTermsForText,
  unsysCanvasLatexTopLevelTerms,
  unsysCanvasPieceData,
  unsysCanvasReplyPieces,
  unsysCanvasTermSourceFromSelection,
} from "@/lib/work-canvas/work-canvas-fragments";
import { UnsysCanvasEventCollector, UNSYS_CANVAS_EVENT_TYPES } from "@/lib/events";

const LONG_REPLY = [
  "The derivative measures how fast a function changes at a point, and it is the slope of the tangent line there.",
  "For a power function the rule is short:",
  "$$\\frac{d}{dx} x^n = n x^{n-1}$$",
  "- Constant factors stay outside.\n- Sums split term by term.\n- Products need the product rule.",
].join("\n\n");

describe("layer 1: reply pieces", () => {
  it("keeps short replies as one piece", () => {
    expect(unsysCanvasReplyPieces("x = 2")).toEqual(["x = 2"]);
    expect(unsysCanvasReplyPieces("One line.\n\nTwo line.")).toEqual(["One line.\n\nTwo line."]);
    expect(unsysCanvasReplyPieces("")).toEqual([]);
  });

  it("splits paragraphs, display math and list items", () => {
    const pieces = unsysCanvasReplyPieces(LONG_REPLY);
    expect(pieces).toEqual([
      "The derivative measures how fast a function changes at a point, and it is the slope of the tangent line there.",
      "For a power function the rule is short:",
      "$$\\frac{d}{dx} x^n = n x^{n-1}$$",
      "- Constant factors stay outside.",
      "- Sums split term by term.",
      "- Products need the product rule.",
    ]);
  });

  it("never cuts inside a multi-line display block and splits math-only lines", () => {
    const text = `${"Setup sentence that is long enough to split. ".repeat(3)}\nThen\n$$a = b\n+ c$$\nafter it.\n\n$x = 1$\n$y = 2$`;
    const pieces = unsysCanvasReplyPieces(text);
    expect(pieces).toContain("$$a = b\n+ c$$");
    expect(pieces).toContain("$x = 1$");
    expect(pieces).toContain("$y = 2$");
    expect(pieces.some((piece) => piece.startsWith("Setup sentence"))).toBe(true);
  });

  it("merges the tail past the piece cap", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Paragraph number ${i} with a bit of text.`).join("\n\n");
    const pieces = unsysCanvasReplyPieces(text, { maxPieces: 5 });
    expect(pieces).toHaveLength(5);
    expect(pieces[4]).toContain("Paragraph number 29");
  });

  it("places a long reply as grouped pieces with source text in customData", () => {
    const scene = applyUnsysCanvasTurnToWorkCanvas(emptyUnsysCanvasScene(), {
      text: LONG_REPLY,
      turnId: "t1",
    });
    const bodies = scene.elements.filter((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body");
    const texts = scene.elements.filter((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "text");
    expect(bodies).toHaveLength(6);
    expect(texts).toHaveLength(6);
    const group = scene.elements[0]!.groupIds[0];
    expect(group).toBeTruthy();
    expect(scene.elements.every((el) => el.groupIds.length === 1 && el.groupIds[0] === group)).toBe(true);
    bodies.forEach((body, index) => {
      const piece = unsysCanvasPieceData(body)!;
      expect(piece.index).toBe(index);
      expect(piece.count).toBe(6);
      expect(piece.origin).toBe(body.id);
      const text = texts.find((el) => el.containerId === body.id)!;
      expect(text).toBeTruthy();
      expect(body.boundElements).toEqual([{ type: "text", id: text.id }]);
      expect(unsysCanvasPieceData(text)!.source).toBe(piece.source);
      expect(text.originalText).toBe(piece.source);
    });
    expect(unsysCanvasPieceData(bodies[2])!.source).toBe("$$\\frac{d}{dx} x^n = n x^{n-1}$$");
    // stacked top to bottom, same width, touching
    for (let i = 1; i < bodies.length; i += 1) {
      expect(bodies[i]!.width).toBe(bodies[0]!.width);
      expect(bodies[i]!.y).toBeCloseTo(bodies[i - 1]!.y + bodies[i - 1]!.height);
    }
    expect(scene.elements.filter((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "header")).toHaveLength(1);
  });

  it("leaves math pieces unfilled and taller so the KaTeX overlay shows", () => {
    const scene = applyUnsysCanvasTurnToWorkCanvas(emptyUnsysCanvasScene(), { text: LONG_REPLY, turnId: "t7" });
    const bodies = scene.elements.filter((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body");
    expect(bodies[2]!.backgroundColor).toBe("transparent");
    expect(bodies[1]!.backgroundColor).not.toBe("transparent");
    expect(bodies[2]!.height).toBeGreaterThan(bodies[1]!.height);
  });

  it("keeps a short reply as the single-body card", () => {
    const scene = applyUnsysCanvasTurnToWorkCanvas(emptyUnsysCanvasScene(), { text: "Short answer.", turnId: "t2" });
    expect(scene.elements.filter((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body")).toHaveLength(1);
    expect(scene.elements.some((el) => el.customData?.[UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY])).toBe(false);
  });

  it("overlap separation moves the pieced card as one unit", () => {
    const scene = applyUnsysCanvasTurnToWorkCanvas(emptyUnsysCanvasScene(), { text: LONG_REPLY, turnId: "t3" });
    const before = scene.elements.map((el) => [el.id, el.x, el.y] as const);
    const after = separateUnsysCanvasGroupOverlaps(scene.elements);
    const dy = after[0]!.y - before[0]![2];
    after.forEach((el, i) => {
      expect(el.y - before[i]![2]).toBeCloseTo(dy);
    });
  });

  it("detaches an Alt-drag copy from the reply group and reports it once", () => {
    const scene = applyUnsysCanvasTurnToWorkCanvas(emptyUnsysCanvasScene(), { text: LONG_REPLY, turnId: "t4" });
    const body = scene.elements.find((el) => unsysCanvasPieceData(el)?.index === 1 && el.type === "rectangle")!;
    const text = scene.elements.find((el) => el.containerId === body.id)!;
    const copyBody = { ...body, id: "copy-body", x: body.x + 600, boundElements: [{ type: "text", id: "copy-text" }] };
    const copyText = { ...text, id: "copy-text", containerId: "copy-body", x: text.x + 600 };
    const result = unsysCanvasDetachCopiedPieces([...scene.elements, copyBody, copyText])!;
    expect(result).not.toBeNull();
    const nextBody = result.elements.find((el) => el.id === "copy-body")!;
    const nextText = result.elements.find((el) => el.id === "copy-text")!;
    expect(nextBody.groupIds).toEqual([]);
    expect(nextText.groupIds).toEqual([]);
    expect(unsysCanvasPieceData(nextBody)).toMatchObject({ origin: "copy-body", copiedFrom: body.id });
    expect(result.events).toEqual([
      expect.objectContaining({ sourceElementId: body.id, newElementId: "copy-body", kind: "text", via: "piece-copy" }),
    ]);
    // originals untouched, and a second pass is a no-op
    expect(result.elements.find((el) => el.id === body.id)).toBe(body);
    expect(unsysCanvasDetachCopiedPieces(result.elements)).toBeNull();
  });

  it("re-keys a whole-reply copy silently (new group, no event)", () => {
    const scene = applyUnsysCanvasTurnToWorkCanvas(emptyUnsysCanvasScene(), { text: LONG_REPLY, turnId: "t5" });
    const copies = scene.elements.map((el) => ({ ...el, id: `c-${el.id}`, groupIds: ["other-group"] }));
    const result = unsysCanvasDetachCopiedPieces([...scene.elements, ...copies])!;
    expect(result.events).toEqual([]);
    expect(result.elements.filter((el) => el.id.startsWith("c-")).every((el) => el.groupIds[0] === "other-group")).toBe(true);
  });
});

describe("layer 2: drop placement and fragments", () => {
  it("maps a client point to scene coordinates through scroll, zoom and offset", () => {
    expect(unsysCanvasClientToScene({ clientX: 300, clientY: 200 }, { scrollX: 0, scrollY: 0, zoom: { value: 1 } })).toEqual({ x: 300, y: 200 });
    expect(
      unsysCanvasClientToScene(
        { clientX: 300, clientY: 200 },
        { scrollX: -100, scrollY: 50, zoom: { value: 2 }, offsetLeft: 100, offsetTop: 40 },
      ),
    ).toEqual({ x: 200, y: 30 });
    expect(unsysCanvasClientToScene({ clientX: 10, clientY: 10 }, { zoom: 0 })).toEqual({ x: 10, y: 10 });
    expect(
      unsysCanvasClientToScene(
        { clientX: 420, clientY: 260 },
        { scrollX: -40, scrollY: 20, zoom: { value: 1.5 }, offsetLeft: 0, offsetTop: 0 },
        { left: 120, top: 80 },
      ),
    ).toEqual({
      x: (420 - 120) / 1.5 - -40,
      y: (260 - 80) / 1.5 - 20,
    });
  });

  it("finds where a ray leaves a box", () => {
    const box = { x: 0, y: 0, width: 100, height: 50 };
    expect(unsysCanvasBoxEdgePoint(box, { x: 500, y: 25 })).toEqual({ x: 100, y: 25 });
    expect(unsysCanvasBoxEdgePoint(box, { x: 50, y: -300 })).toEqual({ x: 50, y: 0 });
  });

  it("builds a text fragment at the drop point with a faint link and leaves the source alone", () => {
    const source = convertToExcalidrawElements([{ type: "text", text: "Alpha beta gamma", x: 0, y: 0 }])[0]!;
    const frozen = JSON.stringify(source);
    const built = buildUnsysCanvasFragment({ source, text: "beta", at: { x: 400, y: 120 } })!;
    expect(built.fragment.x).toBe(400);
    expect(built.fragment.y).toBe(120);
    expect(built.fragment.originalText).toBe("beta");
    expect(built.fragment.customData?.[UNSYS_CANVAS_FRAGMENT_CUSTOM_DATA_KEY]).toEqual({ sourceElementId: source.id, kind: "text" });
    expect(built.link?.type).toBe("arrow");
    expect(built.link?.strokeStyle).toBe("dashed");
    expect(built.link?.opacity).toBeLessThan(100);
    expect(built.link?.customData?.[UNSYS_CANVAS_FRAGMENT_LINK_CUSTOM_DATA_KEY]).toEqual({
      sourceElementId: source.id,
      fragmentId: built.fragment.id,
    });
    const end = (built.link!.points as number[][])[1]!;
    const endX = built.link!.x + end[0]!;
    const endY = built.link!.y + end[1]!;
    const f = built.fragment;
    const onLeft = Math.abs(endX - f.x) < 0.5 && endY >= f.y - 0.5 && endY <= f.y + f.height + 0.5;
    const onTop = Math.abs(endY - f.y) < 0.5 && endX >= f.x - 0.5 && endX <= f.x + f.width + 0.5;
    expect(onLeft || onTop).toBe(true);
    expect(built.link!.x).toBeLessThan(f.x);
    expect(built.event).toEqual({ sourceElementId: source.id, newElementId: built.fragment.id, kind: "text", length: 4, via: "drag" });
    expect(JSON.stringify(source)).toBe(frozen);
  });

  it("skips the link when the drop lands on the source", () => {
    const source = convertToExcalidrawElements([{ type: "text", text: "Alpha beta gamma", x: 0, y: 0 }])[0]!;
    const built = buildUnsysCanvasFragment({ source, text: "beta", at: { x: 5, y: 5 } })!;
    expect(built.link).toBeNull();
    expect(built.elements).toHaveLength(1);
    expect(buildUnsysCanvasFragment({ source, text: "  ", at: { x: 5, y: 5 } })).toBeNull();
  });

  it("marks LaTeX fragments as latex", () => {
    const source = convertToExcalidrawElements([{ type: "text", text: "$a+b$", x: 0, y: 0 }])[0]!;
    const built = buildUnsysCanvasFragment({ source, text: "$a$", at: { x: 300, y: 0 }, via: "term" })!;
    expect(built.event.kind).toBe("latex");
    expect(built.event.via).toBe("term");
  });
});

describe("layer 2: LaTeX terms", () => {
  it("splits relation sides and additive terms at the top level only", () => {
    expect(unsysCanvasLatexTopLevelTerms("\\frac{a+b}{c} + (x+1)^2 = \\sum_i x_i")).toEqual([
      "\\frac{a+b}{c} + (x+1)^2",
      "\\sum_i x_i",
      "\\frac{a+b}{c}",
      "(x+1)^2",
    ]);
  });

  it("keeps the sign on subtraction and ignores unary minus", () => {
    expect(unsysCanvasLatexTopLevelTerms("-a - b + c")).toEqual(["-a", "-b", "c"]);
    expect(unsysCanvasLatexTopLevelTerms("x^-1 + y")).toEqual(["x^-1", "y"]);
  });

  it("does not split inside \\left…\\right or braces", () => {
    expect(unsysCanvasLatexTopLevelTerms("\\left( a + b \\right) \\cdot c")).toEqual([]);
    expect(unsysCanvasLatexTopLevelTerms("f(x) \\le \\left[ x - 1 \\right] + 2")).toEqual([
      "f(x)",
      "\\left[ x - 1 \\right] + 2",
      "\\left[ x - 1 \\right]",
      "2",
    ]);
    expect(unsysCanvasLatexTopLevelTerms("\\frac{1}{2}")).toEqual([]);
  });

  it("lists terms for a board string, with whole spans when there is prose", () => {
    const entries = unsysCanvasLatexTermsForText("So $E = mc^2$ holds.");
    expect(entries.map((entry) => entry.tex)).toEqual(["E = mc^2", "E", "mc^2"]);
    expect(entries.every((entry) => entry.display === false)).toBe(true);
    const display = unsysCanvasLatexTermsForText("$$a + b = c$$");
    expect(display.map((entry) => entry.tex)).toEqual(["a + b", "c", "a", "b"]);
    expect(unsysCanvasLatexTermSource(display[0]!)).toBe("$$a + b$$");
    expect(unsysCanvasLatexTermSource(entries[1]!)).toBe("$E$");
    expect(unsysCanvasLatexTermsForText("no math here")).toEqual([]);
  });

  it("resolves the term source from a selected text or a selected piece container", () => {
    const scene = applyUnsysCanvasTurnToWorkCanvas(emptyUnsysCanvasScene(), { text: LONG_REPLY, turnId: "t6" });
    const body = scene.elements.find((el) => unsysCanvasPieceData(el)?.index === 2 && el.type === "rectangle")!;
    const source = unsysCanvasTermSourceFromSelection(scene.elements, { [body.id]: true });
    expect(source?.containerId).toBe(body.id);
    const all = Object.fromEntries(scene.elements.map((el) => [el.id, true]));
    expect(unsysCanvasTermSourceFromSelection(scene.elements, all)).toBeNull();
    const loose = convertToExcalidrawElements([{ type: "text", text: "$x$", x: 0, y: 0 }]) as UnsysCanvasElement[];
    expect(unsysCanvasTermSourceFromSelection(loose, { [loose[0]!.id]: true })?.id).toBe(loose[0]!.id);
  });
});

describe("fragment:extract event", () => {
  it("is a known event type emitted by the collector", () => {
    const collector = new UnsysCanvasEventCollector();
    const [event] = collector.fragment({ sourceElementId: "a", newElementId: "b", kind: "text", length: 4 });
    expect(event?.type).toBe("fragment:extract");
    expect(event?.payload).toMatchObject({ sourceElementId: "a", newElementId: "b", kind: "text", length: 4 });
    expect(UNSYS_CANVAS_EVENT_TYPES).toContain("fragment:extract");
  });
});
