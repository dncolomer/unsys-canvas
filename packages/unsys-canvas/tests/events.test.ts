import { describe, expect, it } from "vitest";
import { UnsysCanvasEventCollector, UNSYS_CANVAS_EVENT_TYPES } from "../src/lib/events";
import { serializeUnsysCanvasScene } from "../src/lib/work-canvas/work-canvas";
import { readExcalidrawSurface } from "./helpers/surface-source";

describe("UnsysCanvasEventCollector", () => {
  it("emits added/updated/deleted with ids, types, changed props, plus selection and viewport", () => {
    const collector = new UnsysCanvasEventCollector();
    collector.reset(
      serializeUnsysCanvasScene({
        elements: [{ id: "a", type: "rectangle", x: 0, y: 0, width: 10, height: 10, isDeleted: false }],
        appState: { zoom: { value: 1 }, scrollX: 0, scrollY: 0, selectedElementIds: {}, activeTool: { type: "selection" } },
        files: {},
      }),
    );
    const events = collector.observeScene(
      serializeUnsysCanvasScene({
        elements: [
          { id: "a", type: "rectangle", x: 40, y: 10, width: 20, height: 10, isDeleted: false },
          { id: "b", type: "text", x: 8, y: 8, width: 40, height: 20, text: "hello", isDeleted: false },
        ],
        appState: {
          zoom: { value: 1.5 },
          scrollX: 12,
          scrollY: 0,
          selectedElementIds: { b: true },
          activeTool: { type: "text" },
        },
        files: {},
      }),
    );
    const types = events.map((event) => event.type);
    expect(types).toContain("element:added");
    expect(types).toContain("element:updated");
    expect(types).toContain("element:moved");
    expect(types).toContain("element:resized");
    expect(types).toContain("selection:changed");
    expect(types).toContain("tool:changed");
    expect(types).toContain("viewport:changed");
    const added = events.find((event) => event.type === "element:added");
    expect(added?.payload.id).toBe("b");
    expect(added?.payload.type).toBe("text");
    const updated = events.find((event) => event.type === "element:updated" && event.payload.id === "a");
    expect(updated?.payload.changed).toMatchObject({
      x: { from: 0, to: 40 },
      width: { from: 10, to: 20 },
    });
    expect(events.every((event) => typeof event.seq === "number" && event.seq > 0)).toBe(true);
    expect(events.every((event) => typeof event.ts === "number")).toBe(true);
    const seqs = events.map((event) => event.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
  });

  it("records commands, prompt submits, dictation, laser, latex, undo/redo", () => {
    const collector = new UnsysCanvasEventCollector();
    const events = [
      ...collector.command("simplify", { prompt: "make it plain", selectedElements: [{ id: "a" }] }),
      ...collector.prompt("/simplify", { commandId: "simplify" }),
      ...collector.dictate({ phase: "start" }),
      ...collector.dictate({ phase: "text", text: "force" }),
      ...collector.dictate({ phase: "stop" }),
      ...collector.laser({ command: "concepts", targetId: "a" }),
      ...collector.latex({ ids: ["math-1"], count: 1 }),
      ...collector.history("undo"),
      ...collector.history("redo"),
      ...collector.bookmarkSave({ slot: 1 }),
      ...collector.bookmarkJump({ slot: 1 }),
    ];
    expect(events.map((event) => event.type)).toEqual([
      "command:run",
      "prompt:submit",
      "dictate:start",
      "dictate:text",
      "dictate:stop",
      "laser:gesture",
      "latex:render",
      "undo",
      "redo",
      "bookmark:save",
      "bookmark:jump",
    ]);
    expect(events[0]?.payload.args).toMatchObject({ prompt: "make it plain" });
    expect(events[0]?.payload.inputs).toMatchObject({
      prompt: "make it plain",
      selectedElementIds: ["a"],
    });
    const completed = collector.commandComplete("simplify", {
      inputs: { selectedElementIds: ["a"] },
      outputs: { ok: true, text: "plain", addedElementIds: ["n1"] },
    });
    expect(completed[0]?.type).toBe("command:complete");
    expect(completed[0]?.payload.outputs).toMatchObject({ ok: true, text: "plain" });
    expect(UNSYS_CANVAS_EVENT_TYPES).toEqual(expect.arrayContaining(events.map((event) => event.type)));
  });

  it("does not classify or attach proof-of-work fields", () => {
    const collector = new UnsysCanvasEventCollector();
    const source = readExcalidrawSurface();
    expect(source).not.toMatch(/proof of work/i);
    expect(source).not.toMatch(/helios/i);
    const events = collector.command("draw", { prompt: "run it" });
    expect(JSON.stringify(events)).not.toMatch(/pow|proof|helios|calibrate|verification/i);
  });
});
