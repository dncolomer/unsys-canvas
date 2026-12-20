import { describe, expect, it } from "vitest";
import {
  BOARD_INSTRUCTION_NOTE_KEY,
  convertToExcalidrawElements,
  placeUnsysCanvasLabeledNotes,
  serializeUnsysCanvasScene,
  unsysCanvasEstimateNoteSize,
  unsysCanvasFindClearOrigin,
  unsysCanvasPlaceCardStack,
  unsysCanvasPositiveAreaOverlap,
  type UnsysCanvasElement,
  type UnsysCanvasRect,
} from "@/lib/work-canvas/work-canvas";

function sceneOf(elements: UnsysCanvasElement[]) {
  return serializeUnsysCanvasScene({ elements, appState: {}, files: {} });
}

function asRect(el: Pick<UnsysCanvasElement, "x" | "y" | "width" | "height">): UnsysCanvasRect {
  return {
    minX: Number(el.x) || 0,
    minY: Number(el.y) || 0,
    maxX: (Number(el.x) || 0) + (Number(el.width) || 0),
    maxY: (Number(el.y) || 0) + (Number(el.height) || 0),
  };
}

function assertNoOverlaps(rects: UnsysCanvasRect[]) {
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      expect(unsysCanvasPositiveAreaOverlap(rects[i]!, rects[j]!)).toBe(false);
    }
  }
}

describe("overlap-minimizing layout", () => {
  it("estimates wrapped note size including header", () => {
    const short = unsysCanvasEstimateNoteSize("Hi", 240);
    const long = unsysCanvasEstimateNoteSize("A sentence that should wrap across several lines of the note body.", 240);
    expect(short.width).toBeGreaterThan(40);
    expect(short.height).toBeGreaterThan(32);
    expect(long.height).toBeGreaterThan(short.height);
  });

  it("places a card to the right of the anchor when that slot is free", () => {
    const obstacles = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 100, height: 80 },
    ]);
    const origin = unsysCanvasFindClearOrigin({
      box: { width: 120, height: 80 },
      obstacles,
      anchor: asRect(obstacles[0]!),
    });
    expect(origin.x).toBeGreaterThanOrEqual(100);
    expect(
      unsysCanvasPositiveAreaOverlap(asRect({ ...obstacles[0]!, width: 100, height: 80 }), {
        minX: origin.x,
        minY: origin.y,
        maxX: origin.x + 120,
        maxY: origin.y + 80,
      }),
    ).toBe(false);
  });

  it("avoids surrounding obstacles on a crowded board", () => {
    const obstacles = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 160, height: 100 },
      { type: "rectangle", x: 180, y: 0, width: 220, height: 140 },
      { type: "rectangle", x: 0, y: 120, width: 400, height: 80 },
    ]);
    const box = { width: 140, height: 90 };
    const origin = unsysCanvasFindClearOrigin({
      box,
      obstacles,
      anchor: asRect(obstacles[0]!),
    });
    const slot = {
      minX: origin.x,
      minY: origin.y,
      maxX: origin.x + box.width,
      maxY: origin.y + box.height,
    };
    for (const el of obstacles) {
      expect(unsysCanvasPositiveAreaOverlap(slot, asRect(el))).toBe(false);
    }
  });

  it("lays out three question cards and five-plus cards with zero overlaps", () => {
    const blocker = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 200, height: 120, label: { text: "Anchor" } },
    ]);
    const three = unsysCanvasPlaceCardStack({
      boxes: [
        { width: 220, height: 90 },
        { width: 220, height: 90 },
        { width: 220, height: 90 },
      ],
      obstacles: blocker,
      anchor: asRect(blocker[0]!),
    });
    expect(three).toHaveLength(3);
    assertNoOverlaps(
      three.map((origin, index) => ({
        minX: origin.x,
        minY: origin.y,
        maxX: origin.x + 220,
        maxY: origin.y + 90,
      })),
    );

    const labels = ["A", "B", "C", "D", "E", "F"];
    const placed = placeUnsysCanvasLabeledNotes({
      scene: sceneOf(blocker),
      labels,
      near: blocker,
    });
    const bodies = placed.scene.elements
      .filter((el) => !el.isDeleted && el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body")
      .map(asRect);
    expect(bodies.length).toBe(labels.length);
    assertNoOverlaps(bodies);
    for (const body of bodies) {
      for (const el of blocker) {
        expect(unsysCanvasPositiveAreaOverlap(body, asRect(el))).toBe(false);
      }
    }
  });
});
