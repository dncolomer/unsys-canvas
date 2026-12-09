/**
 * Repro: do bookmarks in `appState.unsysCanvasBookmarks` survive Excalidraw
 * onChange, serialize/autosave, and a reload from that snapshot?
 */
import { describe, expect, it } from "vitest";
import {
  convertToExcalidrawElements,
  emptyUnsysCanvasBookmarksState,
  readUnsysCanvasBookmarks,
  saveUnsysCanvasBookmark,
  serializeUnsysCanvasScene,
  unsysCanvasAppStateKeepingDefaultKeys,
  unsysCanvasPersistableAppState,
  unsysCanvasPersistSignature,
  UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas";
import { decodeUnsysCanvasHash, encodeUnsysCanvasHash } from "@/lib/work-canvas/work-canvas-url";

function sceneWithBookmark(): UnsysCanvasScene {
  const [el] = convertToExcalidrawElements([{ type: "text", text: "mark", x: 0, y: 0 }]);
  const saved = saveUnsysCanvasBookmark(emptyUnsysCanvasBookmarksState(), {
    slot: 1,
    view: { scrollX: 40, scrollY: -12, zoom: 1.5 },
    name: "Cluster",
  });
  return serializeUnsysCanvasScene({
    elements: [el!],
    appState: {
      [UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY]: {
        items: saved.state.items,
        lastView: { scrollX: 1, scrollY: 2, zoom: 1 },
      },
    },
    files: {},
  });
}

describe("bookmark appState persistence repro", () => {
  it("serializeUnsysCanvasScene and unsysCanvasPersistableAppState keep the key", () => {
    const scene = sceneWithBookmark();
    expect(readUnsysCanvasBookmarks(scene.appState).items).toHaveLength(1);
    const persistable = unsysCanvasPersistableAppState(scene.appState);
    expect(readUnsysCanvasBookmarks(persistable).items[0]).toMatchObject({
      slot: 1,
      name: "Cluster",
      zoom: 1.5,
    });
    const again = readUnsysCanvasBookmarks(serializeUnsysCanvasScene(scene).appState);
    expect(again.items).toHaveLength(1);
  });

  it("Excalidraw restoreAppState default-keys drop unsysCanvasBookmarks on onChange/reload", () => {
    const scene = sceneWithBookmark();
    const afterExcalidraw = unsysCanvasAppStateKeepingDefaultKeys(scene.appState);
    expect(UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY in afterExcalidraw).toBe(false);
    expect(readUnsysCanvasBookmarks(afterExcalidraw).items).toHaveLength(0);
  });

  it("unsysCanvasPersistSignature includes bookmark items so a save can reach the hash, but ignores lastView", () => {
    const withBookmarks = sceneWithBookmark();
    const without = serializeUnsysCanvasScene({
      elements: withBookmarks.elements,
      appState: {},
      files: withBookmarks.files,
    });
    expect(unsysCanvasPersistSignature(withBookmarks)).not.toBe(unsysCanvasPersistSignature(without));
    const lastViewOnly = serializeUnsysCanvasScene({
      elements: withBookmarks.elements,
      appState: {
        [UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY]: {
          items: readUnsysCanvasBookmarks(withBookmarks.appState).items,
          lastView: { scrollX: 99, scrollY: 99, zoom: 4 },
        },
      },
      files: withBookmarks.files,
    });
    expect(unsysCanvasPersistSignature(withBookmarks)).toBe(unsysCanvasPersistSignature(lastViewOnly));
  });

  it("URL hash would keep bookmarks only if they were still on the scene at encode time", async () => {
    const scene = sceneWithBookmark();
    const encoded = await encodeUnsysCanvasHash(scene);
    expect(encoded.kind).toBe("ok");
    const decoded = await decodeUnsysCanvasHash(encoded.hash);
    expect(readUnsysCanvasBookmarks(decoded?.appState).items).toHaveLength(1);

    const stripped = serializeUnsysCanvasScene({
      elements: scene.elements,
      appState: unsysCanvasAppStateKeepingDefaultKeys(scene.appState),
      files: scene.files,
    });
    const encodedStripped = await encodeUnsysCanvasHash(stripped);
    const decodedStripped = await decodeUnsysCanvasHash(encodedStripped.hash);
    expect(readUnsysCanvasBookmarks(decodedStripped?.appState).items).toHaveLength(0);
  });
});
