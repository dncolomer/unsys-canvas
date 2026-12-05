import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  fuzzyFilterUnsysCanvasCommands,
  unsysCanvasCommandDraft,
  unsysCanvasSlashKeyOpensBar,
} from "@/lib/work-canvas/work-canvas";

const ROOT = join(__dirname, "../src");

describe("command picker", () => {
  it("fuzzy-filters built-in and host commands", () => {
    const extras = [{ id: "host-note", label: "Host note", shortcut: "h" }];
    expect(fuzzyFilterUnsysCanvasCommands("pr", null, extras).map((row) => row.id)).toContain(
      "pretty",
    );
    expect(fuzzyFilterUnsysCanvasCommands("run", null, extras).map((row) => row.id)).toContain(
      "draw",
    );
    expect(fuzzyFilterUnsysCanvasCommands("h", null, extras).map((row) => row.id)[0]).toBe(
      "host-note",
    );
    expect(fuzzyFilterUnsysCanvasCommands("zzz", null, extras)).toEqual([]);
  });

  it("opens with / only while a selection exists, never with Space, and not while typing", () => {
    expect(unsysCanvasSlashKeyOpensBar({ key: "/", selectionActive: true })).toBe(true);
    expect(unsysCanvasSlashKeyOpensBar({ key: " ", selectionActive: true })).toBe(false);
    expect(unsysCanvasSlashKeyOpensBar({ key: "/", selectionActive: false })).toBe(false);
    expect(unsysCanvasSlashKeyOpensBar({ key: " ", selectionActive: false })).toBe(false);
    expect(
      unsysCanvasSlashKeyOpensBar({ key: "/", selectionActive: true, typingInField: true }),
    ).toBe(false);
    expect(unsysCanvasCommandDraft("/pretty").exactId).toBe("pretty");
  });

  it("mounts the picker at the pointer and lists extras with shortcuts", () => {
    const picker = readFileSync(
      join(ROOT, "components/excalidraw-canvas/command-picker.tsx"),
      "utf8",
    );
    const canvas = readFileSync(join(ROOT, "components/ExcalidrawCanvas.tsx"), "utf8");
    const sheet = readFileSync(
      join(ROOT, "components/session-view/session-command-cheatsheet.tsx"),
      "utf8",
    );
    expect(picker).toContain("fuzzyFilterUnsysCanvasCommands");
    expect(picker).toContain("unsysCanvasCommandShortcutLabel");
    expect(picker).toContain("onMouseDown={(event) => event.preventDefault()}");
    expect(canvas).toContain("UnsysCanvasCommandPicker");
    expect(canvas).toContain("UnsysCanvasCommandPickerAffordance");
    expect(canvas).toContain("onContextMenu");
    expect(canvas).toContain("openCommandPickerAt");
    expect(canvas).toContain("pickerSelectedRef");
    expect(sheet).toContain("UNSYS_CANVAS_COMMAND_PICKER_LABEL");
    expect(sheet).toContain("data-unsys-canvas-command-cheatsheet-gesture");
  });
});
