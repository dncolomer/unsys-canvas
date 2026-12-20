import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  fuzzyFilterUnsysCanvasCommands,
  unsysCanvasCommandDraft,
  unsysCanvasCommandsFor,
} from "@/lib/work-canvas/work-canvas";
import {
  UNSYS_CANVAS_CONTEXT_MENU_SELECTORS,
  unsysCanvasContextMenuEntries,
  unsysCanvasContextMenuIsForSelection,
} from "@/lib/work-canvas/work-canvas-context-menu";

const ROOT = join(__dirname, "../src");
const excalidrawRoot = [
  join(__dirname, "../node_modules/@excalidraw/excalidraw"),
  join(__dirname, "../../../node_modules/@excalidraw/excalidraw"),
].find((dir) => existsSync(join(dir, "package.json")))!;

describe("right-click command menu", () => {
  it("lists every registry command, built-ins and host commands, with shortcut labels", () => {
    const extras = [{ id: "host-note", label: "Host note", shortcut: "h", tooltip: "Add a note" }];
    const entries = unsysCanvasContextMenuEntries(extras);
    expect(entries.map((entry) => entry.id)).toEqual(
      unsysCanvasCommandsFor(null, extras).map((command) => command.id),
    );
    for (const id of ["simplify", "draw", "refactor", "questions", "host-note"]) {
      expect(entries.map((entry) => entry.id)).toContain(id);
    }
    const host = entries.find((entry) => entry.id === "host-note");
    expect(host?.label).toBe("Host note");
    expect(host?.title).toBe("Add a note");
    expect(host?.shortcut).toMatch(/H/);
    const questions = entries.find((entry) => entry.id === "questions");
    expect(questions?.shortcut).toMatch(/[⌥].*Alt/);
  });

  it("only decorates the menu Excalidraw opens for a selection", () => {
    const selectionMenu = { querySelector: () => null } as unknown as Element;
    const canvasMenu = { querySelector: () => ({}) } as unknown as Element;
    expect(unsysCanvasContextMenuIsForSelection(selectionMenu)).toBe(true);
    expect(unsysCanvasContextMenuIsForSelection(canvasMenu)).toBe(false);
  });

  it("matches the Excalidraw build the package is pinned to (upgrade tripwire)", () => {
    const S = UNSYS_CANVAS_CONTEXT_MENU_SELECTORS;
    const js = readFileSync(join(excalidrawRoot, "dist/dev/index.js"), "utf8");
    const css = readFileSync(join(excalidrawRoot, "dist/dev/index.css"), "utf8");
    expect(js).toContain('className: "context-menu"');
    expect(js).toContain('className: "context-menu-item__label"');
    expect(js).toContain('className: "context-menu-item__shortcut"');
    expect(js).toContain('className: "context-menu-item-separator"');
    expect(js).toMatch(/clsx\d+\("popover", className\)/);
    expect(js).toContain('"context-menu-popover"');
    expect(js).toContain('"data-testid": actionName');
    expect(js).toContain('name: "selectAll"');
    expect(js).toContain("contextMenu: null");
    for (const name of [S.item, S.label, S.shortcut, S.separator]) {
      expect(css).toContain(`.${name}`);
    }
  });

  it("separates Commands from Excalidraw's items with the native divider and extra spacing", () => {
    const src = readFileSync(join(ROOT, "lib/work-canvas/work-canvas-context-menu.ts"), "utf8");
    expect(src).toContain("hr.className = S.separator");
    expect(src).toContain('padding:0.75rem 0');
    expect(src).toContain('hr.style.cssText = "margin:0;"');
  });

  it("is wired into the canvas and the old slash picker is gone", () => {
    const canvas = readFileSync(join(ROOT, "components/ExcalidrawCanvas.tsx"), "utf8");
    const sheet = readFileSync(
      join(ROOT, "components/session-view/session-command-cheatsheet.tsx"),
      "utf8",
    );
    expect(canvas).toContain("installUnsysCanvasContextMenu");
    expect(canvas).toContain("unsysCanvasContextMenuEntries");
    expect(canvas).not.toContain("onContextMenu");
    expect(canvas).not.toContain("CommandPicker");
    expect(canvas).not.toContain("slashBarOpen");
    expect(sheet).toContain("UNSYS_CANVAS_CONTEXT_MENU_ROW_LABEL");
    expect(sheet).not.toContain("data-unsys-canvas-command-cheatsheet-gesture");
    expect(sheet).not.toContain("Pointer gestures");
  });

  it("still fuzzy-filters commands and parses typed slash drafts", () => {
    const extras = [{ id: "host-note", label: "Host note", shortcut: "h" }];
    expect(fuzzyFilterUnsysCanvasCommands("ques", null, extras).map((row) => row.id)).toContain(
      "questions",
    );
    expect(fuzzyFilterUnsysCanvasCommands("zzz", null, extras)).toEqual([]);
    expect(unsysCanvasCommandDraft("/questions").exactId).toBe("questions");
  });
});
