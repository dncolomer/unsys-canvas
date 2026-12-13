import { describe, expect, it } from "vitest";
import {
  applyUnsysCanvasBoardWrites,
  unsysCanvasSpawnRegionBounds,
  unsysCanvasSpawnRegionCamera,
  UNSYS_CANVAS_LAST_EDITED_BY_KEY,
  UNSYS_CANVAS_NOT_OWNER,
  UNSYS_CANVAS_OWNER_TEAM_KEY,
} from "@/lib/board-policy";
import { serializeUnsysCanvasScene, type UnsysCanvasElement } from "@/lib/work-canvas/work-canvas";

function el(partial: Partial<UnsysCanvasElement> & { id: string }): UnsysCanvasElement {
  return serializeUnsysCanvasScene({
    elements: [{ type: "rectangle", x: 0, y: 0, width: 10, height: 10, ...partial }],
    appState: {},
    files: {},
  }).elements[0]!;
}

describe("team_locked write policy", () => {
  it("stamps owner_team on create and last_edited_by on edit when open", () => {
    const created = applyUnsysCanvasBoardWrites({
      previous: [],
      next: [el({ id: "n", version: 1 })],
      teamId: "red",
      policy: "open",
    });
    expect(created.elements[0]?.customData?.[UNSYS_CANVAS_OWNER_TEAM_KEY]).toBe("red");
    expect(created.elements[0]?.customData?.[UNSYS_CANVAS_LAST_EDITED_BY_KEY]).toBe("red");

    const edited = applyUnsysCanvasBoardWrites({
      previous: created.elements,
      next: [{ ...created.elements[0]!, x: 8, version: 2 }],
      teamId: "red",
      policy: "open",
    });
    expect(edited.rejection).toBeNull();
    expect(edited.elements[0]?.customData?.[UNSYS_CANVAS_LAST_EDITED_BY_KEY]).toBe("red");
    expect(edited.elements[0]?.x).toBe(8);
  });

  it("rejects edits to another team's object with NOT_OWNER", () => {
    const owned = el({
      id: "lock",
      version: 2,
      x: 1,
      customData: { [UNSYS_CANVAS_OWNER_TEAM_KEY]: "blue" },
    });
    const result = applyUnsysCanvasBoardWrites({
      previous: [owned],
      next: [{ ...owned, x: 50, version: 3 }],
      teamId: "red",
      policy: "team_locked",
    });
    expect(result.rejection?.code).toBe(UNSYS_CANVAS_NOT_OWNER);
    expect(result.rejectedIds).toEqual(["lock"]);
    expect(result.elements[0]?.x).toBe(1);
  });

  it("allows editing unowned objects and own objects when team_locked", () => {
    const free = el({ id: "free", version: 1, x: 0 });
    const mine = el({
      id: "mine",
      version: 1,
      x: 0,
      customData: { [UNSYS_CANVAS_OWNER_TEAM_KEY]: "red" },
    });
    const result = applyUnsysCanvasBoardWrites({
      previous: [free, mine],
      next: [
        { ...free, x: 4, version: 2 },
        { ...mine, x: 9, version: 2 },
      ],
      teamId: "red",
      policy: "team_locked",
    });
    expect(result.rejection).toBeNull();
    expect(result.elements.find((item) => item.id === "free")?.x).toBe(4);
    expect(result.elements.find((item) => item.id === "mine")?.x).toBe(9);
  });
});

describe("spawnRegion camera", () => {
  it("centers the viewport on the host-supplied region", () => {
    const bounds = unsysCanvasSpawnRegionBounds({ x: 100, y: 200, width: 40, height: 20 });
    expect(bounds).toEqual({ minX: 100, minY: 200, maxX: 140, maxY: 220 });
    const camera = unsysCanvasSpawnRegionCamera(
      { x: 100, y: 200, width: 40, height: 20 },
      { width: 400, height: 300, zoom: { value: 1 } },
    );
    expect(camera).toEqual({ scrollX: 80, scrollY: -60 });
  });

  it("treats a point region as zero-size bounds", () => {
    const camera = unsysCanvasSpawnRegionCamera({ x: 50, y: 25 }, { width: 100, height: 100 });
    expect(camera).toEqual({ scrollX: 0, scrollY: 25 });
  });
});
