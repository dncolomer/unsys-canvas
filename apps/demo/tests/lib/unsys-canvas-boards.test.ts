import { describe, expect, it } from "vitest";
import {
  UNSYS_CANVAS_BOARDS,
  unsysCanvasBlankBoardHref,
  unsysCanvasBoardHash,
  unsysCanvasBoardHref,
  unsysCanvasDirectoryHref,
} from "@/lib/unsys-canvas-boards";
import { decodeUnsysCanvasHash, UNSYS_CANVAS_HASH_PREFIX } from "unsys-canvas/core";
import { readRepo } from "../helpers/surface-source";

describe("unsys-canvas board directory", () => {
  it("parses hashes from full URLs and builds board hrefs", () => {
    expect(unsysCanvasBoardHash("http://localhost:3000/#tc1.abc")).toBe("tc1.abc");
    expect(unsysCanvasBoardHash("#tc1.abc")).toBe("tc1.abc");
    expect(unsysCanvasBoardHref("tc1.abc")).toBe("/board/#tc1.abc");
    expect(unsysCanvasBlankBoardHref()).toBe("/board/");
    expect(unsysCanvasDirectoryHref()).toBe("/");
  });

  it("ships only decodable catalog boards", async () => {
    for (const board of UNSYS_CANVAS_BOARDS) {
      expect(board.hash.startsWith(UNSYS_CANVAS_HASH_PREFIX)).toBe(true);
      const scene = await decodeUnsysCanvasHash(board.hash);
      expect(scene).not.toBeNull();
      expect(scene!.elements.filter((el) => !el.isDeleted).length).toBeGreaterThan(0);
    }
  });

  it("wires the directory home page and a boards link on the canvas", () => {
    expect(readRepo("app/page.tsx")).toContain("UnsysCanvasDirectory");
    expect(readRepo("app/board/page.tsx")).toContain("UnsysCanvasApp");
    const app = readRepo("components/unsys-canvas-app.tsx");
    expect(app).toContain("UnsysCanvasBoardsMenu");
    const menu = readRepo("components/unsys-canvas-boards-menu.tsx");
    expect(menu).toContain("data-unsys-canvas-boards-link");
    expect(menu).toContain("unsysCanvasDirectoryHref");
    expect(menu).toContain("data-unsys-canvas-delete-board");
    const directory = readRepo("components/unsys-canvas-directory.tsx");
    expect(directory).toContain("data-unsys-canvas-directory");
    expect(directory).toContain("unsysCanvasBoardHref");
    expect(directory).toContain("listUnsysCanvasDirectoryBoards");
    expect(readRepo("components/unsys-canvas-app.tsx")).toContain("UnsysCanvasSaveBoard");
  });
});
