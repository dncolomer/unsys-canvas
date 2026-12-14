import { describe, expect, it } from "vitest";
import {
  UnsysCanvasPresenceStore,
  mergeUnsysCanvasCollaborators,
  travelUnsysCanvasPresence,
  unsysCanvasPresenceCollaborators,
} from "@/lib/presence";
import { serializeUnsysCanvasScene, type UnsysCanvasElement } from "@/lib/work-canvas/work-canvas";

function el(partial: Partial<UnsysCanvasElement> & { id: string }): UnsysCanvasElement {
  return serializeUnsysCanvasScene({
    elements: [{ type: "rectangle", x: 10, y: 20, width: 40, height: 20, ...partial }],
    appState: {},
    files: {},
  }).elements[0]!;
}

describe("presence", () => {
  it("upserts labelled cursors without creating scene objects", () => {
    const store = new UnsysCanvasPresenceStore();
    store.upsert({ actorId: "a", label: "Ada", kind: "human", color: "#70b1ec", x: 12, y: 8 });
    store.upsert({ actorId: "b", label: "Ben", kind: "agent", x: 40, y: 60 });
    const listed = store.list();
    expect(listed.map((item) => item.label)).toEqual(["Ada", "Ben"]);
    const collabs = store.collaborators();
    expect(collabs.get("a")?.username).toBe("Ada");
    expect(collabs.get("a")?.pointer).toEqual({ x: 12, y: 8, tool: "pointer" });
    expect(collabs.get("b")?.username).toBe("Ben");
  });

  it("travels to a canvas object center", () => {
    const store = new UnsysCanvasPresenceStore();
    store.upsert({ actorId: "a", label: "Ada", x: 0, y: 0 });
    const result = store.travelTo("a", "mark-1", { elements: [el({ id: "mark-1" })] });
    expect(result).toBe("object");
    expect(store.list()[0]).toMatchObject({ actorId: "a", x: 30, y: 30 });
  });

  it("travels to a side-panel control id", () => {
    const focused: string[] = [];
    const moved = travelUnsysCanvasPresence({
      cursors: new Map(),
      actorId: "bot",
      target: "sidepanel.probe.run",
      focusControl: (id) => {
        focused.push(id);
        return true;
      },
    });
    expect(moved.result).toBe("control");
    expect(focused).toEqual(["sidepanel.probe.run"]);
    expect(moved.cursors.get("bot")?.label).toBe("bot");
  });

  it("merges host presence into the collab collaborators map", () => {
    const collab = new Map([
      ["peer", { id: "peer", username: "Peer", pointer: { x: 1, y: 1, tool: "pointer" as const } }],
    ]);
    const presence = unsysCanvasPresenceCollaborators([
      { actorId: "ada", label: "Ada", kind: "human", x: 9, y: 4 },
    ]);
    const merged = mergeUnsysCanvasCollaborators(collab, presence);
    expect(merged.get("peer")?.username).toBe("Peer");
    expect(merged.get("ada")?.username).toBe("Ada");
  });
});
