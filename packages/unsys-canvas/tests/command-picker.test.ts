import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  fuzzyFilterUnsysCanvasCommands,
  placeUnsysCanvasCommandPicker,
  placeUnsysCanvasCommandPickerAffordance,
  unsysCanvasCommandDraft,
  unsysCanvasSelectionHostRect,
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

  it("anchors the picker to the selection box in screen coordinates, and to the pointer when nothing is selected", () => {
    const viewport = { width: 800, height: 600 };
    // Scene (100,80) 40x20, scroll (-100,-50), zoom 2, no container offset.
    const appState = {
      scrollX: -100,
      scrollY: -50,
      zoom: { value: 2 },
      offsetLeft: 0,
      offsetTop: 0,
      width: 800,
      height: 600,
    };
    const elements = [{ x: 100, y: 80, width: 40, height: 20, isDeleted: false }];
    const selection = unsysCanvasSelectionHostRect(elements, appState);
    expect(selection).toEqual({ left: 0, top: 60, right: 80, bottom: 100 });
    const below = placeUnsysCanvasCommandPicker({ selection, viewport });
    expect(below.left).toBe(8);
    expect(below.top).toBe(108);

    const offsetState = { ...appState, offsetLeft: 40, offsetTop: 10 };
    const offsetRect = unsysCanvasSelectionHostRect(elements, offsetState);
    expect(offsetRect).toEqual({ left: 40, top: 70, right: 120, bottom: 110 });
    const offsetPlaced = placeUnsysCanvasCommandPicker({ selection: offsetRect, viewport });
    expect(offsetPlaced.left).toBe(40);
    expect(offsetPlaced.top).toBe(118);

    const tight = placeUnsysCanvasCommandPicker({
      selection: { left: 20, top: 500, right: 80, bottom: 560 },
      viewport,
    });
    expect(tight.left).toBe(20);
    expect(tight.top).toBe(500 - 8 - 220);

    const clamped = placeUnsysCanvasCommandPicker({
      selection: { left: 700, top: 40, right: 780, bottom: 80 },
      viewport,
    });
    expect(clamped.left).toBe(800 - 264 - 8);
    expect(clamped.top).toBe(88);

    const atPointer = placeUnsysCanvasCommandPicker({
      selection: null,
      pointer: { x: 120, y: 90 },
      viewport,
    });
    expect(atPointer).toEqual({ left: 120, top: 90 });

    const affordance = placeUnsysCanvasCommandPickerAffordance({
      selection: { left: 10, top: 20, right: 80, bottom: 50 },
      viewport,
    });
    expect(affordance).toEqual({ left: 10, top: 58 });
  });

  it("mounts the picker next to the selection and lists extras with shortcuts", () => {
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
    expect(canvas).toContain("placeUnsysCanvasCommandPicker");
    expect(canvas).toContain("placeUnsysCanvasCommandPickerAffordance");
    expect(canvas).toContain("pickerSelectedRef");
    expect(sheet).toContain("UNSYS_CANVAS_COMMAND_PICKER_LABEL");
    expect(sheet).toContain("data-unsys-canvas-command-cheatsheet-gesture");
  });
});
