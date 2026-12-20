import { describe, expect, it } from "vitest";
import {
  applyUnsysCanvasAskReply,
  BOARD_INSTRUCTION_NOTE_KEY,
  buildUnsysCanvasDrawUserMessage,
  convertToExcalidrawElements,
  parseUnsysCanvasAskReply,
  parseUnsysCanvasExecutionPieces,
  placeUnsysCanvasDrawReply,
  runUnsysCanvasCommand,
  serializeUnsysCanvasScene,
  unsysCanvasPositiveAreaOverlap,
  type UnsysCanvasElement,
} from "@/lib/work-canvas/work-canvas";

function sceneOf(elements: UnsysCanvasElement[]) {
  return serializeUnsysCanvasScene({ elements, appState: {}, files: {} });
}

function bodyRects(elements: readonly UnsysCanvasElement[]) {
  return elements
    .filter(
      (el) =>
        !el.isDeleted && el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body",
    )
    .map((el) => ({
      minX: Number(el.x) || 0,
      minY: Number(el.y) || 0,
      maxX: (Number(el.x) || 0) + (Number(el.width) || 0),
      maxY: (Number(el.y) || 0) + (Number(el.height) || 0),
    }));
}

describe("Do/run execution", () => {
  it("prompts the model to execute the selected request", () => {
    const selected = convertToExcalidrawElements([
      { type: "text", text: "Compute 17 * 19 and show the product.", x: 10, y: 10 },
    ]);
    const prompt = buildUnsysCanvasDrawUserMessage({ selectedElements: selected });
    expect(prompt).toMatch(/Execute the request/);
    expect(prompt).toMatch(/Do the work now/);
    expect(prompt).toMatch(/Do not narrate/);
    expect(prompt).toContain("17 * 19");
    const run = runUnsysCanvasCommand({
      action: "draw",
      scene: sceneOf(selected),
      selectedElements: selected,
    });
    expect(run.ask).toEqual({ kind: "draw", prompt: "Do/run" });
  });

  it("parses math, multi-part, and malformed replies", () => {
    expect(parseUnsysCanvasExecutionPieces('{"result":"323"}')).toEqual(['{"result":"323"}']);
    expect(parseUnsysCanvasExecutionPieces(JSON.stringify({ parts: ["$$x=2$$", "Check: 1+1=2"] }))).toEqual([
      "$$x=2$$",
      "Check: 1+1=2",
    ]);
    expect(parseUnsysCanvasExecutionPieces("1. First step\n2. Second step\n3. Third step")).toEqual([
      "First step",
      "Second step",
      "Third step",
    ]);
    expect(parseUnsysCanvasExecutionPieces("not json at all")).toEqual(["not json at all"]);
    expect(parseUnsysCanvasExecutionPieces("")).toEqual([]);
    const parsed = parseUnsysCanvasAskReply(JSON.stringify({ result: "323" }));
    expect(parsed.message).toBe("323");
    const fallback = parseUnsysCanvasAskReply("plain 42");
    expect(fallback.message).toBe("plain 42");
  });

  it("places a concrete math result beside the selection", () => {
    const selected = convertToExcalidrawElements([
      { type: "text", text: "What is 17*19?", x: 0, y: 0 },
    ]);
    const live = sceneOf(selected);
    const next = applyUnsysCanvasAskReply({
      kind: "draw",
      live,
      selectedElements: selected,
      payload: { text: "323", raw: '{"result":"323"}' },
    });
    expect(next.elements.some((el) => String(el.originalText || el.text || "").includes("323"))).toBe(
      true,
    );
    expect(next.elements.some((el) => el.id === selected[0]!.id && !el.isDeleted)).toBe(true);
  });

  it("places multi-part output as non-overlapping cards", () => {
    const selected = convertToExcalidrawElements([
      { type: "text", text: "List three steps to isolate x in 2x+1=5.", x: 0, y: 0 },
    ]);
    const next = placeUnsysCanvasDrawReply(sceneOf(selected), selected, {
      text: JSON.stringify({
        parts: ["Subtract 1: 2x=4", "Divide by 2: x=2", "Check: 2(2)+1=5"],
      }),
    });
    const bodies = bodyRects(next.elements);
    expect(bodies.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        expect(unsysCanvasPositiveAreaOverlap(bodies[i]!, bodies[j]!)).toBe(false);
      }
    }
  });
});
