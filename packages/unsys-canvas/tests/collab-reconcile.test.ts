import { describe, expect, it } from "vitest";
import {
  reconcileUnsysCanvasElements,
  reconcileUnsysCanvasFiles,
  reconcileUnsysCanvasScene,
  shouldDiscardRemoteUnsysCanvasElement,
} from "@/lib/collaboration/collab-reconcile";
import { serializeUnsysCanvasScene, type UnsysCanvasElement } from "@/lib/work-canvas/work-canvas";

function el(partial: Partial<UnsysCanvasElement> & { id: string }): UnsysCanvasElement {
  return serializeUnsysCanvasScene({
    elements: [{ type: "rectangle", x: 0, y: 0, width: 10, height: 10, ...partial }],
    appState: {},
    files: {},
  }).elements[0]!;
}

describe("unsys-canvas collaboration reconcile", () => {
  it("keeps the local element when its version is newer", () => {
    const local = el({ id: "a", version: 4, versionNonce: 9, x: 1 });
    const remote = el({ id: "a", version: 3, versionNonce: 99, x: 8 });
    expect(shouldDiscardRemoteUnsysCanvasElement(local, remote)).toBe(true);
    expect(reconcileUnsysCanvasElements([local], [remote]).map((item) => item.x)).toEqual([1]);
  });

  it("keeps the local element on a version tie when its versionNonce is lower", () => {
    const local = el({ id: "a", version: 2, versionNonce: 3, x: 1 });
    const remote = el({ id: "a", version: 2, versionNonce: 9, x: 8 });
    expect(shouldDiscardRemoteUnsysCanvasElement(local, remote)).toBe(true);
    expect(reconcileUnsysCanvasElements([local], [remote])[0]?.x).toBe(1);
  });

  it("takes the remote element when it is strictly newer", () => {
    const local = el({ id: "a", version: 2, versionNonce: 50, x: 1 });
    const remote = el({ id: "a", version: 3, versionNonce: 1, x: 8 });
    expect(shouldDiscardRemoteUnsysCanvasElement(local, remote)).toBe(false);
    expect(reconcileUnsysCanvasElements([local], [remote])[0]?.x).toBe(8);
  });

  it("takes remote on a version tie when remote versionNonce is lower", () => {
    const local = el({ id: "a", version: 2, versionNonce: 20, x: 1 });
    const remote = el({ id: "a", version: 2, versionNonce: 4, x: 8 });
    expect(reconcileUnsysCanvasElements([local], [remote])[0]?.x).toBe(8);
  });

  it("ignores remote updates for elements the local user is editing", () => {
    const local = el({ id: "drag", version: 1, versionNonce: 1, x: 1 });
    const remote = el({ id: "drag", version: 9, versionNonce: 1, x: 80 });
    const merged = reconcileUnsysCanvasElements([local], [remote], { editingIds: ["drag"] });
    expect(merged[0]?.x).toBe(1);
  });

  it("adds remote-only elements and keeps local-only ones, including deletions", () => {
    const keep = el({ id: "keep", version: 1, x: 0 });
    const gone = el({ id: "gone", version: 4, isDeleted: true, x: 2 });
    const added = el({ id: "new", version: 1, x: 3 });
    const merged = reconcileUnsysCanvasElements([keep, gone], [keep, added]);
    expect(merged.map((item) => item.id).sort()).toEqual(["gone", "keep", "new"]);
    expect(merged.find((item) => item.id === "gone")?.isDeleted).toBe(true);
  });

  it("merges binary files without dropping local-only assets", () => {
    const files = reconcileUnsysCanvasFiles(
      { a: { id: "a" }, b: { id: "b" } },
      { b: { id: "b", dataURL: "data:image/png;base64,xx" }, c: { id: "c" } },
    );
    expect(Object.keys(files).sort()).toEqual(["a", "b", "c"]);
    expect((files.b as { dataURL?: string }).dataURL).toContain("base64");
  });

  it("reconciles a scene snapshot used after a command result", () => {
    const local = {
      elements: [el({ id: "src", version: 1, text: "term" })],
      files: {},
    };
    const remote = {
      elements: [
        el({ id: "src", version: 1, text: "term" }),
        el({ id: "cmd", version: 1, text: "simpler term" }),
      ],
      files: {},
    };
    const next = reconcileUnsysCanvasScene(local, remote);
    expect(next.elements.map((item) => item.id).sort()).toEqual(["cmd", "src"]);
  });
});
