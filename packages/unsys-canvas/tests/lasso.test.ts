import { describe, expect, it } from "vitest";
import {
  convertToExcalidrawElements,
  unsysCanvasLassoSelectIds,
  unsysCanvasPointInPolygon,
  unsysCanvasPolygonIntersectsRect,
  unsysCanvasSegmentsIntersect,
} from "@/lib/work-canvas/work-canvas";

function boxLoop(x: number, y: number, w: number, h: number) {
  return [
    { x: x - 4, y: y - 4 },
    { x: x + w + 4, y: y - 4 },
    { x: x + w + 4, y: y + h + 4 },
    { x: x - 4, y: y + h + 4 },
  ];
}

describe("lasso geometry", () => {
  it("detects points inside a closed polygon", () => {
    const square = boxLoop(0, 0, 40, 40);
    expect(unsysCanvasPointInPolygon({ x: 20, y: 20 }, square)).toBe(true);
    expect(unsysCanvasPointInPolygon({ x: 80, y: 80 }, square)).toBe(false);
  });

  it("detects segment and rectangle intersection", () => {
    expect(
      unsysCanvasSegmentsIntersect(
        { x: 0, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
        { x: 10, y: 0 },
      ),
    ).toBe(true);
    expect(
      unsysCanvasPolygonIntersectsRect(boxLoop(0, 0, 20, 20), {
        minX: 10,
        minY: 10,
        maxX: 40,
        maxY: 40,
      }),
    ).toBe(true);
    expect(
      unsysCanvasPolygonIntersectsRect(boxLoop(0, 0, 10, 10), {
        minX: 40,
        minY: 40,
        maxX: 80,
        maxY: 80,
      }),
    ).toBe(false);
  });

  it("selects live marks inside the loop and expands groups", () => {
    const [inside, outside, partner] = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 40, height: 30 },
      { type: "rectangle", x: 400, y: 0, width: 40, height: 30 },
      { type: "rectangle", x: 80, y: 0, width: 40, height: 30 },
    ]);
    inside!.groupIds = ["g1"];
    partner!.groupIds = ["g1"];
    const ids = unsysCanvasLassoSelectIds([inside!, outside!, partner!], boxLoop(0, 0, 40, 30));
    expect(ids).toEqual(expect.arrayContaining([inside!.id, partner!.id]));
    expect(ids).not.toContain(outside!.id);
  });

  it("adds to the current selection when additive", () => {
    const [a, b] = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 30, height: 30 },
      { type: "rectangle", x: 200, y: 0, width: 30, height: 30 },
    ]);
    const ids = unsysCanvasLassoSelectIds([a!, b!], boxLoop(200, 0, 30, 30), [a!.id], true);
    expect(ids).toEqual(expect.arrayContaining([a!.id, b!.id]));
  });
});
