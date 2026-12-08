import { describe, expect, it } from "vitest";
import {
  defaultUnsysCanvasBoardTitle,
  deleteSavedUnsysCanvasBoard,
  firstUnsysCanvasBoardText,
  hrefAfterDeletingOpenBoard,
  mergeUnsysCanvasBoards,
  parseHiddenCatalogBoardIds,
  parseSavedUnsysCanvasBoards,
  removeSavedUnsysCanvasBoard,
  saveUnsysCanvasBoard,
  unsysCanvasBoardAddedStamp,
  upsertSavedUnsysCanvasBoard,
  UNSYS_CANVAS_HIDDEN_CATALOG_BOARDS_STORAGE,
  type UnsysCanvasBoardStorage,
} from "@/lib/unsys-canvas-saved-boards";
import type { UnsysCanvasBoard } from "@/lib/unsys-canvas-boards";
import {
  encodeUnsysCanvasHash,
  readStoredUnsysCanvasBookmarks,
  serializeUnsysCanvasScene,
  unsysCanvasBookmarksStorageKey,
  writeStoredUnsysCanvasBookmarks,
  UNSYS_CANVAS_HASH_PREFIX,
} from "unsys-canvas/core";
import { readRepo } from "../helpers/surface-source";

function memoryStorage(initial: Record<string, string> = {}): UnsysCanvasBoardStorage & {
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

const CATALOG: readonly UnsysCanvasBoard[] = [
  {
    id: "2026-11-30",
    title: "Session 2026-11-30",
    added: "2026-11-30",
    note: "First saved board.",
    hash: `${UNSYS_CANVAS_HASH_PREFIX}catalogfirst`,
  },
];

describe("unsys-canvas saved boards", () => {
  it("names a board from the first text mark or the date", () => {
    expect(
      firstUnsysCanvasBoardText({
        elements: [
          { type: "rectangle", isDeleted: false },
          { type: "text", isDeleted: true, text: "gone" },
          { type: "text", text: "  Hello\nworld  " },
        ],
      }),
    ).toBe("Hello world");
    expect(defaultUnsysCanvasBoardTitle({ text: "Hello world this is a very long title that should be clipped for the list" }).length).toBe(60);
    expect(defaultUnsysCanvasBoardTitle({ now: new Date(2026, 11, 3, 12, 0) })).toBe("Board 2026-12-03");
    expect(unsysCanvasBoardAddedStamp(new Date(2026, 11, 3, 9, 5))).toBe("2026-12-03 09:05");
  });

  it("upserts a named snapshot without dropping other saved boards", () => {
    const hash = `${UNSYS_CANVAS_HASH_PREFIX}abc`;
    const first = upsertSavedUnsysCanvasBoard([], {
      title: "Alpha",
      hash: `#${hash}`,
      now: new Date(2026, 11, 3, 10, 0),
      id: "local-1",
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = upsertSavedUnsysCanvasBoard(first.boards, {
      title: "Beta",
      hash: `${UNSYS_CANVAS_HASH_PREFIX}def`,
      now: new Date(2026, 11, 3, 11, 0),
      id: "local-2",
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.boards.map((board) => board.id)).toEqual(["local-2", "local-1"]);
    const renamed = upsertSavedUnsysCanvasBoard(second.boards, {
      title: "Alpha 2",
      hash,
      now: new Date(2026, 11, 3, 12, 0),
    });
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.board.id).toBe("local-1");
    expect(renamed.board.title).toBe("Alpha 2");
    expect(renamed.boards).toHaveLength(2);
    expect(renamed.boards[0]?.id).toBe("local-1");
  });

  it("rejects empty or foreign hashes", () => {
    expect(upsertSavedUnsysCanvasBoard([], { title: "Nope", hash: "" }).ok).toBe(false);
    expect(upsertSavedUnsysCanvasBoard([], { title: "Nope", hash: "other.abc" }).ok).toBe(false);
  });

  it("persists through storage and lists saved boards above the catalog", async () => {
    const scene = serializeUnsysCanvasScene({
      elements: [{ type: "text", id: "keep", x: 0, y: 0, text: "share me", originalText: "share me" }],
      appState: {},
      files: {},
    });
    const encoded = await encodeUnsysCanvasHash(scene);
    expect(encoded.kind).toBe("ok");
    const storage = memoryStorage();
    const saved = saveUnsysCanvasBoard(
      { title: "My board", hash: encoded.hash, now: new Date(2026, 11, 3, 8, 0) },
      storage,
    );
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const parsed = parseSavedUnsysCanvasBoards(storage.getItem("unsys-canvas.savedBoards"));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.title).toBe("My board");
    expect(parsed[0]?.hash.startsWith(UNSYS_CANVAS_HASH_PREFIX)).toBe(true);
    const listed = mergeUnsysCanvasBoards(CATALOG, parsed);
    expect(listed[0]?.id).toBe(saved.board.id);
    expect(listed[0]?.origin).toBe("local");
    expect(listed.some((board) => board.id === CATALOG[0]?.id)).toBe(true);
  });

  it("reports quota failures instead of throwing", () => {
    const storage: UnsysCanvasBoardStorage = {
      getItem() {
        return "[]";
      },
      setItem() {
        throw new Error("quota");
      },
      removeItem() {},
    };
    const result = saveUnsysCanvasBoard(
      { title: "Big", hash: `${UNSYS_CANVAS_HASH_PREFIX}abc` },
      storage,
    );
    expect(result).toEqual({ ok: false, reason: "quota" });
  });

  it("wires the autosave board chip on the canvas and reads saved boards in the directory", () => {
    const app = readRepo("components/unsys-canvas-app.tsx");
    expect(app).toContain("UnsysCanvasBoardMenu");
    expect(app).toContain("flushHash");
    expect(app).toContain("encodeUnsysCanvasHash");
    expect(app).toContain("replaceUnsysCanvasLocationHash");
    expect(app).not.toContain("data-unsys-canvas-copy-link");
    const menu = readRepo("components/unsys-canvas-board-menu.tsx");
    // No Save button: the open board is saved by useUnsysCanvasAutosave.
    expect(menu).not.toContain("data-unsys-canvas-save-board");
    expect(app).toContain("useUnsysCanvasAutosave");
    expect(readRepo("lib/use-unsys-canvas-autosave.ts")).toContain("autosaveUnsysCanvasBoard");
    // Cmd/Ctrl+K stays free for the search box and Excalidraw's Add link.
    expect(app).not.toMatch(/key\.toLowerCase\(\) === "k"/);
    const directory = readRepo("components/unsys-canvas-directory.tsx");
    expect(directory).toContain("listUnsysCanvasDirectoryBoards");
    expect(directory).toContain("data-unsys-canvas-board-origin");
    expect(directory).toContain("data-unsys-canvas-delete-board");
    expect(directory).toContain("confirmDeleteUnsysCanvasBoard");
    expect(menu).toContain("data-unsys-canvas-boards-menu");
    expect(menu).toContain("data-unsys-canvas-delete-board");
    expect(menu).toContain("confirmDeleteUnsysCanvasBoard");
    expect(readRepo("lib/use-unsys-canvas-autosave.ts")).toContain("hrefAfterDeletingOpenBoard");
    expect(menu).toContain("data-unsys-canvas-boards-link");
  });

  it("deletes a saved board from storage and leaves catalog boards alone", () => {
    const first = upsertSavedUnsysCanvasBoard([], {
      title: "Alpha",
      hash: `${UNSYS_CANVAS_HASH_PREFIX}abc`,
      id: "local-1",
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = upsertSavedUnsysCanvasBoard(first.boards, {
      title: "Beta",
      hash: `${UNSYS_CANVAS_HASH_PREFIX}def`,
      id: "local-2",
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const removed = removeSavedUnsysCanvasBoard(second.boards, "local-2");
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.deleted.id).toBe("local-2");
    expect(removed.boards.map((board) => board.id)).toEqual(["local-1"]);
    expect(removeSavedUnsysCanvasBoard(removed.boards, "catalog-1").ok).toBe(false);

    const storage = memoryStorage();
    const saved = saveUnsysCanvasBoard(
      { title: "Keep", hash: `${UNSYS_CANVAS_HASH_PREFIX}aaa`, now: new Date(2026, 11, 3, 8, 0) },
      storage,
    );
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const extra = saveUnsysCanvasBoard(
      { title: "Drop", hash: `${UNSYS_CANVAS_HASH_PREFIX}bbb`, now: new Date(2026, 11, 3, 9, 0) },
      storage,
    );
    expect(extra.ok).toBe(true);
    if (!extra.ok) return;
    const deleted = deleteSavedUnsysCanvasBoard(extra.board.id, storage);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.boards.map((board) => board.id)).toEqual([saved.board.id]);
    expect(parseSavedUnsysCanvasBoards(storage.getItem("unsys-canvas.savedBoards"))).toHaveLength(1);
  });

  it("removes the board's bookmark key when a saved board is deleted", () => {
    const storage = memoryStorage();
    const saved = saveUnsysCanvasBoard(
      { title: "Keep", hash: `${UNSYS_CANVAS_HASH_PREFIX}aaa`, now: new Date(2026, 11, 3, 8, 0) },
      storage,
    );
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    writeStoredUnsysCanvasBookmarks(
      saved.board.id,
      [{ id: "bm-1", slot: 1, name: "Home", scrollX: 0, scrollY: 0, zoom: 1 }],
      storage,
    );
    expect(readStoredUnsysCanvasBookmarks(saved.board.id, storage)).toHaveLength(1);
    const deleted = deleteSavedUnsysCanvasBoard(saved.board.id, storage);
    expect(deleted.ok).toBe(true);
    expect(readStoredUnsysCanvasBookmarks(saved.board.id, storage)).toEqual([]);
    expect(storage.getItem(unsysCanvasBookmarksStorageKey(saved.board.id) as string)).toBeNull();
  });


  it("hides a catalog board so it stays off the directory after reload", () => {
    const storage = memoryStorage();
    const deleted = deleteSavedUnsysCanvasBoard(CATALOG[0]!.id, storage, CATALOG);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.deleted.id).toBe("2026-11-30");
    const listed = mergeUnsysCanvasBoards(
      CATALOG,
      parseSavedUnsysCanvasBoards(storage.getItem("unsys-canvas.savedBoards")),
      parseHiddenCatalogBoardIds(storage.getItem(UNSYS_CANVAS_HIDDEN_CATALOG_BOARDS_STORAGE)),
    );
    expect(listed.map((board) => board.id)).toEqual([]);
    const again = deleteSavedUnsysCanvasBoard(CATALOG[0]!.id, storage, CATALOG);
    expect(again.ok).toBe(true);
    expect(
      parseHiddenCatalogBoardIds(storage.getItem(UNSYS_CANVAS_HIDDEN_CATALOG_BOARDS_STORAGE)),
    ).toEqual(["2026-11-30"]);
  });

  it("does not bring a catalog board back after its local copy is deleted", () => {
    const storage = memoryStorage();
    const saved = saveUnsysCanvasBoard(
      {
        title: "First saved board.",
        hash: CATALOG[0]!.hash,
        now: new Date(2026, 11, 3, 8, 0),
      },
      storage,
    );
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const listedBefore = mergeUnsysCanvasBoards(
      CATALOG,
      parseSavedUnsysCanvasBoards(storage.getItem("unsys-canvas.savedBoards")),
    );
    expect(listedBefore).toHaveLength(1);
    expect(listedBefore[0]?.origin).toBe("local");
    const deleted = deleteSavedUnsysCanvasBoard(saved.board.id, storage, CATALOG);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    const listed = mergeUnsysCanvasBoards(
      CATALOG,
      parseSavedUnsysCanvasBoards(storage.getItem("unsys-canvas.savedBoards")),
      parseHiddenCatalogBoardIds(storage.getItem(UNSYS_CANVAS_HIDDEN_CATALOG_BOARDS_STORAGE)),
    );
    expect(listed).toHaveLength(0);
    expect(
      parseHiddenCatalogBoardIds(storage.getItem(UNSYS_CANVAS_HIDDEN_CATALOG_BOARDS_STORAGE)),
    ).toEqual(["2026-11-30"]);
  });

  it("falls back to another saved board or a blank canvas when the open board is deleted", () => {
    const remaining = [
      {
        id: "local-keep",
        title: "Keep",
        added: "2026-12-03",
        hash: `${UNSYS_CANVAS_HASH_PREFIX}keep`,
        origin: "local" as const,
      },
    ];
    expect(
      hrefAfterDeletingOpenBoard({
        deletedHash: `${UNSYS_CANVAS_HASH_PREFIX}gone`,
        remaining,
        currentHash: `#${UNSYS_CANVAS_HASH_PREFIX}other`,
      }),
    ).toBeNull();
    expect(
      hrefAfterDeletingOpenBoard({
        deletedHash: `${UNSYS_CANVAS_HASH_PREFIX}gone`,
        remaining,
        currentHash: `#${UNSYS_CANVAS_HASH_PREFIX}gone`,
      }),
    ).toBe(`/board/#${UNSYS_CANVAS_HASH_PREFIX}keep`);
    expect(
      hrefAfterDeletingOpenBoard({
        deletedHash: `${UNSYS_CANVAS_HASH_PREFIX}gone`,
        remaining: [],
        currentHash: `${UNSYS_CANVAS_HASH_PREFIX}gone`,
      }),
    ).toBe("/board/");
  });
});
