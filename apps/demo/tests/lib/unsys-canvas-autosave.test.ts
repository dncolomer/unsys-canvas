import { describe, expect, it } from "vitest";
import { UNSYS_CANVAS_HASH_PREFIX } from "unsys-canvas/core";
import {
  autosaveUnsysCanvasBoard,
  duplicateSavedUnsysCanvasBoard,
  filterUnsysCanvasBoards,
  findSavedUnsysCanvasBoardByHash,
  parseSavedUnsysCanvasBoards,
  renameSavedUnsysCanvasBoard,
} from "@/lib/unsys-canvas-saved-boards";
import { unsysCanvasSceneSignature } from "@/lib/use-unsys-canvas-autosave";

const hash = (tail: string) => `${UNSYS_CANVAS_HASH_PREFIX}${tail}`;

describe("autosave keeps one entry per open board", () => {
  it("creates an entry, then follows the board as its hash changes", () => {
    const first = autosaveUnsysCanvasBoard([], { id: null, hash: hash("one"), title: "Sketch" });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = autosaveUnsysCanvasBoard(first.boards, {
      id: first.board.id,
      hash: hash("two"),
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.boards).toHaveLength(1);
    expect(second.board.id).toBe(first.board.id);
    expect(second.board.title).toBe("Sketch");
    expect(second.board.hash).toBe(hash("two"));
  });

  it("rejects an empty or foreign hash", () => {
    expect(autosaveUnsysCanvasBoard([], { id: null, hash: "" }).ok).toBe(false);
    expect(autosaveUnsysCanvasBoard([], { id: null, hash: "uc1.room.key" }).ok).toBe(false);
  });

  it("renames by id and ignores blank names", () => {
    const made = autosaveUnsysCanvasBoard([], { id: "a", hash: hash("x"), title: "Old" });
    if (!made.ok) throw new Error("setup");
    expect(renameSavedUnsysCanvasBoard(made.boards, "a", "  New name ")?.[0].title).toBe("New name");
    expect(renameSavedUnsysCanvasBoard(made.boards, "a", "   ")).toBeNull();
    expect(renameSavedUnsysCanvasBoard(made.boards, "missing", "x")).toBeNull();
  });

  it("duplicates into a separate entry that survives a reload with the same hash", () => {
    const made = autosaveUnsysCanvasBoard([], { id: "a", hash: hash("x"), title: "Limits" });
    if (!made.ok) throw new Error("setup");
    const copy = duplicateSavedUnsysCanvasBoard(made.boards, "a");
    expect(copy?.board.title).toBe("Limits copy");
    expect(copy?.board.id).not.toBe("a");
    expect(copy?.boards).toHaveLength(2);
    const reloaded = parseSavedUnsysCanvasBoards(JSON.stringify(copy?.boards));
    expect(reloaded).toHaveLength(2);
    expect(findSavedUnsysCanvasBoardByHash(reloaded, hash("x"))?.title).toBe("Limits copy");
  });

  it("filters the switcher by title, ignoring case", () => {
    const boards = [
      { id: "1", title: "Fractions warm-up", added: "", hash: hash("a") },
      { id: "2", title: "Limits sketch", added: "", hash: hash("b") },
    ];
    expect(filterUnsysCanvasBoards(boards, "LIM").map((b) => b.id)).toEqual(["2"]);
    expect(filterUnsysCanvasBoards(boards, "").length).toBe(2);
    expect(filterUnsysCanvasBoards(boards, "zzz")).toEqual([]);
  });

  it("fingerprints only live elements so opening a board is not an edit", () => {
    const a = unsysCanvasSceneSignature({
      elements: [
        { id: "1", version: 1, versionNonce: 5 },
        { id: "2", version: 3, versionNonce: 9, isDeleted: true },
      ],
    } as never);
    const b = unsysCanvasSceneSignature({ elements: [{ id: "1", version: 1, versionNonce: 5 }] } as never);
    const c = unsysCanvasSceneSignature({ elements: [{ id: "1", version: 2, versionNonce: 6 }] } as never);
    expect(a).toBe(b);
    expect(c).not.toBe(a);
  });
});
