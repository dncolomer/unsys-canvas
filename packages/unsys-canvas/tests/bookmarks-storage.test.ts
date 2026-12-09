import { describe, expect, it } from "vitest";
import {
  copyStoredUnsysCanvasBookmarks,
  deleteStoredUnsysCanvasBookmarks,
  emptyUnsysCanvasBookmarksState,
  hydrateUnsysCanvasBookmarks,
  jumpUnsysCanvasBookmark,
  mergeUnsysCanvasBookmarkItems,
  parseStoredUnsysCanvasBookmarks,
  readStoredUnsysCanvasBookmarks,
  readUnsysCanvasBookmarks,
  saveUnsysCanvasBookmark,
  unsysCanvasBookmarkBoardIdentity,
  unsysCanvasBookmarksStorageKey,
  writeStoredUnsysCanvasBookmarks,
  UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY,
  UNSYS_CANVAS_BOOKMARKS_STORAGE_PREFIX,
  type UnsysCanvasBookmark,
  type UnsysCanvasBookmarkStorage,
} from "@/lib/work-canvas/work-canvas";

function memoryStorage(initial: Record<string, string> = {}): UnsysCanvasBookmarkStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key]! : null;
    },
    setItem(key, value) {
      data[key] = value;
    },
    removeItem(key) {
      delete data[key];
    },
  };
}

function bookmark(slot: 1 | 2 | 3 | 4, name: string): UnsysCanvasBookmark {
  return {
    id: `bm-${slot}`,
    slot,
    name,
    scrollX: slot * 10,
    scrollY: slot * -4,
    zoom: 1 + slot * 0.1,
  };
}

describe("bookmark localStorage adapter", () => {
  it("namespaces keys by saved-board id or hash", () => {
    expect(unsysCanvasBookmarkBoardIdentity({ id: " local-1 ", hash: "tc1.abc" })).toBe("local-1");
    expect(unsysCanvasBookmarkBoardIdentity({ id: "", hash: "#tc1.abc" })).toBe("tc1.abc");
    expect(unsysCanvasBookmarkBoardIdentity({ id: null, hash: "" })).toBeNull();
    expect(unsysCanvasBookmarksStorageKey("local-1")).toBe(`${UNSYS_CANVAS_BOOKMARKS_STORAGE_PREFIX}local-1`);
    expect(unsysCanvasBookmarksStorageKey("")).toBeNull();
  });

  it("round-trips items and never stores lastView", () => {
    const storage = memoryStorage();
    const saved = saveUnsysCanvasBookmark(emptyUnsysCanvasBookmarksState(), {
      slot: 2,
      view: { scrollX: 8, scrollY: 3, zoom: 2 },
      name: "Cluster",
    });
    const withBack = jumpUnsysCanvasBookmark(saved.state, saved.bookmark, {
      scrollX: 0,
      scrollY: 0,
      zoom: 1,
    });
    expect(withBack.lastView).not.toBeNull();
    expect(writeStoredUnsysCanvasBookmarks("board-a", withBack.items, storage)).toBe(true);
    const raw = storage.getItem(`${UNSYS_CANVAS_BOOKMARKS_STORAGE_PREFIX}board-a`);
    expect(raw).toBeTruthy();
    expect(raw).not.toContain("lastView");
    const loaded = readStoredUnsysCanvasBookmarks("board-a", storage);
    expect(loaded).toHaveLength(1);
    expect(loaded[0]).toMatchObject({ slot: 2, name: "Cluster", zoom: 2 });
    const hydrated = hydrateUnsysCanvasBookmarks({
      appState: {
        [UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY]: {
          items: loaded,
          lastView: { scrollX: 9, scrollY: 9, zoom: 3 },
        },
      },
      storedItems: loaded,
    });
    expect(hydrated.lastView).toBeNull();
  });

  it("merges by slot and lets localStorage win when both copies exist", () => {
    const scene = [bookmark(1, "Scene one"), bookmark(2, "Scene two")];
    const stored = [bookmark(2, "Stored two"), bookmark(3, "Stored three")];
    expect(mergeUnsysCanvasBookmarkItems(scene, stored).map((row) => [row.slot, row.name])).toEqual([
      [1, "Scene one"],
      [2, "Stored two"],
      [3, "Stored three"],
    ]);
    expect(mergeUnsysCanvasBookmarkItems(scene, []).map((row) => row.name)).toEqual(["Scene one", "Scene two"]);
    expect(mergeUnsysCanvasBookmarkItems([], stored).map((row) => row.name)).toEqual([
      "Stored two",
      "Stored three",
    ]);
  });

  it("copies on duplicate and removes the key on delete", () => {
    const storage = memoryStorage();
    writeStoredUnsysCanvasBookmarks("src", [bookmark(1, "Home")], storage);
    expect(copyStoredUnsysCanvasBookmarks("src", "copy", storage)).toBe(true);
    expect(readStoredUnsysCanvasBookmarks("copy", storage)[0]?.name).toBe("Home");
    deleteStoredUnsysCanvasBookmarks("src", storage);
    expect(readStoredUnsysCanvasBookmarks("src", storage)).toEqual([]);
    expect(storage.getItem(`${UNSYS_CANVAS_BOOKMARKS_STORAGE_PREFIX}src`)).toBeNull();
  });

  it("is SSR-safe and swallows quota / private-mode errors", () => {
    expect(readStoredUnsysCanvasBookmarks("board", null)).toEqual([]);
    expect(writeStoredUnsysCanvasBookmarks("board", [bookmark(1, "x")], null)).toBe(false);
    const quota: UnsysCanvasBookmarkStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readStoredUnsysCanvasBookmarks("board", quota)).toEqual([]);
    expect(writeStoredUnsysCanvasBookmarks("board", [bookmark(1, "x")], quota)).toBe(false);
    expect(() => deleteStoredUnsysCanvasBookmarks("board", quota)).not.toThrow();
    expect(parseStoredUnsysCanvasBookmarks("{not json")).toEqual([]);
  });

  it("hydrates a reload from storage even when appState was stripped", () => {
    const storage = memoryStorage();
    writeStoredUnsysCanvasBookmarks("local-1", [bookmark(4, "After reload")], storage);
    const hydrated = hydrateUnsysCanvasBookmarks({
      appState: {},
      storedItems: readStoredUnsysCanvasBookmarks("local-1", storage),
    });
    expect(hydrated.items[0]).toMatchObject({ slot: 4, name: "After reload" });
    expect(readUnsysCanvasBookmarks({}).items).toHaveLength(0);
  });
});
