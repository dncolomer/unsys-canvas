import { describe, expect, it } from "vitest";
import {
  acceptUnsysCanvasPrettyEdit,
  applyUnsysCanvasAskReply,
  buildUnsysCanvasPrettyUserMessage,
  parseUnsysCanvasPrettyEdits,
  runUnsysCanvasModelAsk,
  type UnsysCanvasElement,
  type UnsysCanvasRunModel,
} from "@/lib/work-canvas/work-canvas";
import { freeLines, mathNote, rectTextArrow, sceneOf, threeBoxes } from "./helpers/pretty-fixtures";

const FORBIDDEN = /selected mark|pretty|placeholder|untitled/i;

function run(source: UnsysCanvasElement[], raw = "") {
  const live = sceneOf(source);
  const before = new Set(live.elements.map((el) => el.id));
  const next = applyUnsysCanvasAskReply({
    kind: "pretty",
    live,
    selectedElements: source,
    payload: { text: "", raw },
  });
  const copies = next.elements.filter((el) => !el.isDeleted && el.customData?.ilePrettyFrom && !before.has(el.id));
  const byFrom = (id: string) => copies.filter((el) => el.customData?.ilePrettyFrom === id);
  return { live, next, copies, byFrom, before };
}

const rectOf = (el: UnsysCanvasElement) => ({
  minX: Number(el.x),
  minY: Number(el.y),
  maxX: Number(el.x) + Number(el.width),
  maxY: Number(el.y) + Number(el.height),
});

/** What every Pretty result must satisfy. */
function expectFaithful(source: UnsysCanvasElement[], result: ReturnType<typeof run>) {
  const { next, copies, before } = result;
  // Originals are untouched and still live.
  for (const el of source) expect(next.elements.find((x) => x.id === el.id)?.isDeleted).toBe(false);
  // One copy per source mark that has a kind, same kind, same text.
  for (const el of source) {
    const mine = result.byFrom(el.id);
    expect(mine, `${el.type} ${el.id}`).toHaveLength(1);
    expect(mine[0]!.type).toBe(el.type);
    if (el.type === "text") expect(mine[0]!.originalText).toBe(String(el.originalText || el.text));
  }
  expect(copies).toHaveLength(source.length);
  // No invented text, no leaked placeholder labels, and no rewritten element kinds.
  const sourceTexts = new Set(source.filter((e) => e.type === "text").map((e) => String(e.originalText || e.text)));
  for (const el of copies.filter((e) => e.type === "text")) {
    expect(sourceTexts.has(String(el.originalText))).toBe(true);
    expect(String(el.originalText)).not.toMatch(FORBIDDEN);
  }
  // Containment: text stays inside its shape and the pair is cross-linked.
  const copyById = new Map(copies.map((e) => [e.id, e]));
  for (const label of copies.filter((e) => e.type === "text" && e.containerId)) {
    const container = copyById.get(String(label.containerId))!;
    expect(container).toBeTruthy();
    expect((container.boundElements as Array<{ id: string }>).some((b) => b.id === label.id)).toBe(true);
    const c = rectOf(container);
    const l = rectOf(label);
    expect(l.minX).toBeGreaterThanOrEqual(c.minX - 0.5);
    expect(l.maxX).toBeLessThanOrEqual(c.maxX + 0.5);
    expect(l.minY).toBeGreaterThanOrEqual(c.minY - 0.5);
    expect(l.maxY).toBeLessThanOrEqual(c.maxY + 0.5);
  }
  // New marks sit to the right of everything selected.
  const sourceRight = Math.max(...source.map((e) => rectOf(e).maxX));
  const fresh = copies.filter((e) => !before.has(e.id));
  expect(Math.min(...fresh.map((e) => rectOf(e).minX))).toBeGreaterThan(sourceRight);
  // Exactly one link arrow from the original selection to the result.
  const links = next.elements.filter(
    (e) => e.type === "arrow" && !e.isDeleted && e.customData?.ilePretty && !e.customData?.ilePrettyFrom,
  );
  expect(links).toHaveLength(1);
}

describe("Pretty keeps the structure of the note", () => {
  it("rectangle with text inside plus an arrow: same three marks, no invented bars or labels", () => {
    const source = rectTextArrow();
    const result = run(source);
    expectFaithful(source, result);
    const [rect, label, arr] = source;
    const rectCopy = result.byFrom(rect!.id)[0]!;
    const labelCopy = result.byFrom(label!.id)[0]!;
    const arrowCopy = result.byFrom(arr!.id)[0]!;
    expect(rectCopy.type).toBe("rectangle");
    expect(labelCopy.containerId).toBe(rectCopy.id);
    expect(labelCopy.textAlign).toBe("center");
    expect(labelCopy.verticalAlign).toBe("middle");
    // The arrow comes out of the rectangle (bound to it) and still points down-right.
    expect((arrowCopy.startBinding as { elementId: string }).elementId).toBe(rectCopy.id);
    expect(arrowCopy.endBinding).toBeNull();
    const [, end] = arrowCopy.points as number[][];
    expect(end![0]).toBeGreaterThan(0);
    expect(end![1]).toBeGreaterThan(0);
    expect(Math.abs(Math.abs(end![0]!) - Math.abs(end![1]!))).toBeLessThan(2); // snapped to 45 degrees
    // Nothing but these marks: rect, its text, the arrow, and the one link arrow.
    expect(result.copies.map((e) => e.type).sort()).toEqual(["arrow", "rectangle", "text"]);
    // Label is centred in the box, not left near the top as drawn.
    const lc = rectOf(labelCopy);
    const rc = rectOf(rectCopy);
    expect(Math.abs((lc.minY + lc.maxY) / 2 - (rc.minY + rc.maxY) / 2)).toBeLessThan(1.5);
  });

  it("free text lines: same lines, one left edge, even spacing, one font", () => {
    const source = freeLines();
    const result = run(source);
    expectFaithful(source, result);
    const copies = source.map((el) => result.byFrom(el.id)[0]!);
    expect(new Set(copies.map((c) => c.x)).size).toBe(1);
    expect(new Set(copies.map((c) => c.fontFamily)).size).toBe(1);
    expect(new Set(copies.map((c) => c.fontSize)).size).toBe(1);
    // Reading order is kept.
    const ys = copies.map((c) => Number(c.y));
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    const gaps = [0, 1].map((i) => ys[i + 1]! - (ys[i]! + Number(copies[i]!.height)));
    expect(Math.abs(gaps[0]! - gaps[1]!)).toBeLessThanOrEqual(1);
  });

  it("three boxes and two arrows: boxes aligned and equal, arrows connect the same pairs", () => {
    const source = threeBoxes();
    const result = run(source);
    expectFaithful(source, result);
    const boxes = source.filter((e) => e.type === "rectangle");
    const copies = boxes.map((b) => result.byFrom(b.id)[0]!);
    // One row, same size, same gaps.
    expect(new Set(copies.map((c) => Number(c.y) + Number(c.height) / 2)).size).toBe(1);
    expect(new Set(copies.map((c) => c.width)).size).toBe(1);
    expect(new Set(copies.map((c) => c.height)).size).toBe(1);
    const xs = copies.map((c) => Number(c.x));
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    const gap1 = xs[1]! - (xs[0]! + Number(copies[0]!.width));
    const gap2 = xs[2]! - (xs[1]! + Number(copies[1]!.width));
    expect(Math.abs(gap1 - gap2)).toBeLessThanOrEqual(1);
    expect(gap1).toBeGreaterThanOrEqual(80);
    // Both arrows are now bound: box 1 to box 2, and box 2 to box 3.
    const arrows = source.filter((e) => e.type === "arrow").map((a) => result.byFrom(a.id)[0]!);
    const pair = (a: UnsysCanvasElement) => [
      (a.startBinding as { elementId: string }).elementId,
      (a.endBinding as { elementId: string }).elementId,
    ];
    expect(pair(arrows[0]!)).toEqual([copies[0]!.id, copies[1]!.id]);
    expect(pair(arrows[1]!)).toEqual([copies[1]!.id, copies[2]!.id]);
    // Each box knows its arrows.
    for (const c of copies) {
      const ids = (c.boundElements as Array<{ id: string; type: string }>).filter((b) => b.type === "arrow");
      expect(ids.length).toBeGreaterThan(0);
    }
    // Labels travelled with their boxes.
    expect(result.copies.filter((e) => e.type === "text").map((e) => e.originalText)).toEqual(["Idea", "Try it", "Result"]);
  });

  it("a math note keeps its wording and its box; a LaTeX fix from the model is applied only to that mark", () => {
    const source = mathNote();
    const plain = run(source);
    expectFaithful(source, plain);
    const mathLabel = source.find((e) => e.type === "text" && e.containerId)!;
    const free = source.find((e) => e.type === "text" && !e.containerId)!;
    const fixed = run(
      source,
      JSON.stringify({
        marks: [
          { id: mathLabel.id, text: "$x^2 + \\frac{1}{2} = 3$" },
          { id: free.id, text: "Solve for x where x>0" },
          { id: "not-a-mark", text: "Invented" },
        ],
      }),
    );
    expect(fixed.byFrom(mathLabel.id)[0]!.originalText).toBe("$x^2 + \\frac{1}{2} = 3$");
    expect(fixed.byFrom(free.id)[0]!.originalText).toBe("Solve for x where x>0");
    expect(fixed.copies.some((e) => e.originalText === "Invented")).toBe(false);
    expect(fixed.copies).toHaveLength(source.length);
    // The original marks keep their own wording.
    expect(fixed.next.elements.find((e) => e.id === mathLabel.id)!.originalText).toBe("x^2 + 1/2 = 3");
  });
});

describe("Pretty text edits", () => {
  it("accepts typo and LaTeX fixes, refuses invention and placeholders", () => {
    expect(acceptUnsysCanvasPrettyEdit("distnce", "distance")).toBe("distance");
    expect(acceptUnsysCanvasPrettyEdit("x^2+1/2", "$x^2 + \\frac{1}{2}$")).toBe("$x^2 + \\frac{1}{2}$");
    expect(acceptUnsysCanvasPrettyEdit("hgjhgjhghjhgj", "Selected mark")).toBeNull();
    expect(acceptUnsysCanvasPrettyEdit("hgjhgjhghjhgj", "A tidy heading for the note")).toBeNull();
    expect(acceptUnsysCanvasPrettyEdit("force", "")).toBeNull();
    expect(acceptUnsysCanvasPrettyEdit("force", "force")).toBeNull();
    expect(acceptUnsysCanvasPrettyEdit("short", "x".repeat(200))).toBeNull();
  });

  it("reads marks from model JSON and ignores prose, shapes and bad JSON", () => {
    expect(parseUnsysCanvasPrettyEdits('{"marks":[{"id":"a","text":"b"}]}')).toEqual({ a: "b" });
    expect(parseUnsysCanvasPrettyEdits('```json\n{"edits":{"a":"b"}}\n```')).toEqual({ a: "b" });
    expect(parseUnsysCanvasPrettyEdits('{"text":"Title","elements":[{"type":"rectangle"}]}')).toEqual({});
    expect(parseUnsysCanvasPrettyEdits("not json")).toEqual({});
    expect(parseUnsysCanvasPrettyEdits("")).toEqual({});
  });

  it("the model request carries structure (what is inside what, what an arrow joins) and a proofreading-only prompt", async () => {
    const source = rectTextArrow();
    source[2]!.startBinding = { elementId: source[0]!.id, focus: 0, gap: 4 };
    const seen: string[] = [];
    const runModel: UnsysCanvasRunModel = async (request) => {
      seen.push(...request.messages.map((m) => m.content));
      return { text: '{"marks":[]}' };
    };
    await runUnsysCanvasModelAsk(runModel, {
      commandId: "pretty",
      scene: sceneOf(source),
      selectedElements: source,
      prompt: "Pretty",
    });
    const all = seen.join("\n");
    expect(all).toContain(`inside=${source[0]!.id}`);
    expect(all).toContain(`from=${source[0]!.id}`);
    expect(all).toContain('text="hgjhgjhghjhgj"');
    expect(all).toMatch(/never add, remove, merge or invent marks/i);
    expect(all).not.toMatch(/frame|container or|title or header|palette/i);
    expect(buildUnsysCanvasPrettyUserMessage({ selectedElements: [] })).toContain("There is no text to correct");
  });

  it("a reply with prose and shapes cannot add content", () => {
    const source = freeLines();
    const live = sceneOf(source);
    const next = applyUnsysCanvasAskReply({
      kind: "pretty",
      live,
      selectedElements: source,
      payload: {
        text: "Selected mark",
        elements: [{ type: "rectangle", x: 0, y: 0, width: 100, height: 20 }],
        raw: '{"text":"Selected mark","elements":[{"type":"rectangle"}]}',
      },
    });
    const added = next.elements.filter((e) => !live.elements.some((o) => o.id === e.id) && !e.isDeleted);
    expect(added.filter((e) => e.type === "rectangle")).toHaveLength(0);
    expect(added.some((e) => String(e.originalText || "").match(/selected mark/i))).toBe(false);
  });
});
