import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  applyUnsysCanvasAskReply,
  buildUnsysCanvasPrettyUserMessage,
  buildUnsysCanvasSimplifyUserMessage,
  convertToExcalidrawElements,
  expandUnsysCanvasCommandSelection,
  UNSYS_CANVAS_COMMANDS,
  formatUnsysCanvasUnparseableReply,
  unsysCanvasCommandDraft,
  unsysCanvasCommandReplacesSelection,
  unsysCanvasCommandsFor,
  unsysCanvasSceneVisiblyChanged,
  unsysCanvasSplitTextChunks,
  runUnsysCanvasCommand,
  serializeUnsysCanvasScene,
  BOARD_INSTRUCTION_NOTE_KEY,
  UNSYS_CANVAS_END_ARROWHEAD,
  UNSYS_CANVAS_FAN_BRACKET_KEY,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas";
import { readExcalidrawSurface } from "./helpers/surface-source";

const ROOT = join(__dirname, "../src");

function sceneOf(elements: UnsysCanvasElement[]): UnsysCanvasScene {
  return serializeUnsysCanvasScene({ elements, appState: {}, files: {} });
}

function liveText(scene: UnsysCanvasScene): string[] {
  return scene.elements
    .filter((el) => el.type === "text" && !el.isDeleted)
    .map((el) => String(el.originalText || el.text || "").replace(/\s+/g, " ").trim());
}

describe("work-canvas command buttons actually mutate the board", () => {
  it("lists the live commands and wires sidebar clicks through the runner", () => {
    expect(UNSYS_CANVAS_COMMANDS.map((command) => command.id)).toEqual([
      "simplify",
      "breakdown",
      "concepts",
      "draw",
      "refactor",
      "pretty",
      "connect",
      "focus-latest",
    ]);
    expect(UNSYS_CANVAS_COMMANDS.map((command) => command.label)).toEqual([
      "Simplify",
      "Subdivide",
      "Concepts",
      "Do/run",
      "Refactor",
      "Pretty",
      "Connect",
      "Focus on latest generated element",
    ]);
    const canvas = readExcalidrawSurface();
    expect(canvas).toContain("runUnsysCanvasCommand");
    expect(canvas).toContain("applyUnsysCanvasAskReply");
    expect(canvas).toContain("outcome.notice");
    expect(canvas).toContain("outcome.ask.kind");
    expect(canvas.indexOf("if (outcome.ask)")).toBeGreaterThan(canvas.indexOf("if (outcome.changed)"));
    expect(canvas).toContain("applyLocalCanvasEdit(outcome.scene, outcome.parts, !outcome.ask)");
    expect(canvas).toContain("unsysCanvasRevealScroll");
    expect(canvas).toContain("unsysCanvasCommandShortcutKeyFromEvent");
    expect(canvas).toContain('askInput.kind !== "concepts"');
    const applyLocal = canvas.slice(
      canvas.indexOf("const applyLocalCanvasEdit"),
      canvas.indexOf("if (outcome.changed)"),
    );
    expect(applyLocal).toContain("unsysCanvasRevealScroll");
    expect(applyLocal).not.toContain("scrollToContent");
    const guide = readFileSync(join(ROOT, "components/session-view/session-guide-panel.tsx"), "utf8");
    expect(guide).toContain("bridge.run(command.id)");
    expect(guide).not.toContain("UnsysCanvasDictateButton");
    const commandsHook = readFileSync(join(ROOT, "components/excalidraw-canvas/use-work-canvas-commands.ts"), "utf8");
    expect(commandsHook).toContain("submitPrompt");
    expect(commandsHook).toContain("placeUnsysCanvasPromptAnswer");
    expect(commandsHook).not.toContain("commitLiveDictateRef");
    for (const _command of UNSYS_CANVAS_COMMANDS) {
      expect(guide).toContain(`data-unsys-canvas-command={command.id}`);
    }
  });

  it("breaks down labeled rectangles, containerId captions, and clause labels", () => {
    const source =
      "First clause names the last-resort test. Second clause names discrimination.";
    const labeled = convertToExcalidrawElements([
      { type: "rectangle", x: 20, y: 20, width: 200, height: 80, label: { text: source } },
    ]);
    const container = labeled.find((el) => el.type === "rectangle")!;
    const labeledRun = runUnsysCanvasCommand({
      action: "breakdown",
      scene: sceneOf(labeled),
      selectedElements: [container],
    });
    expect(labeledRun.changed).toBe(true);
    expect(
      labeledRun.scene.elements.filter((el) => el.customData?.ileBreakdown && el.type === "rectangle")
        .length,
    ).toBeGreaterThanOrEqual(2);

    const caption = labeled.find((el) => el.type === "text")!;
    const stripped = labeled.map((el) =>
      el.id === container.id ? { ...el, boundElements: null } : el,
    );
    expect(stripped.find((el) => el.id === container.id)?.boundElements).toBeNull();
    expect(caption.containerId).toBe(container.id);
    const byContainer = runUnsysCanvasCommand({
      action: "breakdown",
      scene: sceneOf(stripped),
      selectedElements: [stripped.find((el) => el.id === container.id)!],
    });
    expect(byContainer.changed).toBe(true);
    expect(
      byContainer.scene.elements.filter((el) => el.customData?.ileBreakdown && el.type === "rectangle")
        .length,
    ).toBeGreaterThanOrEqual(2);

    expect(unsysCanvasSplitTextChunks("Force: Newton's first law").length).toBeGreaterThanOrEqual(2);
    const clause = convertToExcalidrawElements([
      { type: "text", text: "Force: Newton's first law", x: 0, y: 0 },
    ]);
    const clauseRun = runUnsysCanvasCommand({
      action: "breakdown",
      scene: sceneOf(clause),
      selectedElements: clause,
    });
    expect(clauseRun.changed).toBe(true);
    expect(liveText(clauseRun.scene)).toEqual(expect.arrayContaining(["Force", "Newton's first law"]));
  });

  it("stays quiet when nothing is selected", () => {
    const empty = runUnsysCanvasCommand({
      action: "simplify",
      scene: sceneOf([]),
      selectedElements: [],
    });
    expect(empty.changed).toBe(false);
    expect(empty.notice).toBeNull();
  });

  it("posts a board notice when Subdivide cannot run, instead of going silent", () => {
    const word = convertToExcalidrawElements([{ type: "text", text: "Force", x: 0, y: 0 }]);
    const short = runUnsysCanvasCommand({
      action: "breakdown",
      scene: sceneOf(word),
      selectedElements: word,
    });
    expect(short.changed).toBe(false);
    expect(short.notice).toBe("Need at least two words to subdivide.");

    const rect = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 80, height: 40 },
    ]);
    const unlabeled = runUnsysCanvasCommand({
      action: "breakdown",
      scene: sceneOf(rect),
      selectedElements: rect,
    });
    expect(unlabeled.changed).toBe(false);
    expect(unlabeled.notice).toBe("Select text, or a labeled shape, to subdivide.");
  });

  it("Subdivide keeps the original mark and fans parts out with one stem into a bracket", () => {
    const source =
      "First clause names the last-resort test. Second clause names discrimination.";
    const free = convertToExcalidrawElements([{ type: "text", text: source, x: 40, y: 80 }]);
    const originalId = free[0]!.id;
    const run = runUnsysCanvasCommand({
      action: "breakdown",
      scene: sceneOf(free),
      selectedElements: free,
    });
    expect(run.changed).toBe(true);
    expect(run.scene.elements.some((el) => el.id === originalId && !el.isDeleted)).toBe(true);
    const arrows = run.scene.elements.filter(
      (el) => el.type === "arrow" && el.customData?.ileBreakdown && !el.isDeleted,
    );
    const brackets = run.scene.elements.filter(
      (el) => el.type === "line" && el.customData?.[UNSYS_CANVAS_FAN_BRACKET_KEY] && !el.isDeleted,
    );
    expect(arrows).toHaveLength(1);
    expect(brackets).toHaveLength(1);
    expect(arrows[0]!.points?.[0]).toEqual([0, 0]);
    expect(brackets[0]!.points?.[0]).toEqual([0, 0]);
    expect(arrows[0]!.endArrowhead).toBe(UNSYS_CANVAS_END_ARROWHEAD);
    expect(arrows[0]!.endBinding).toEqual(
      expect.objectContaining({ elementId: brackets[0]!.id }),
    );
    expect(run.scene.elements.filter((el) => el.customData?.ileBreakdown && el.type === "rectangle").length).toBeGreaterThanOrEqual(
      2,
    );
    expect(run.parts.every((el) => !el.customData?.ileBreakdown)).toBe(true);
    expect(run.parts.some((el) => el.id === originalId)).toBe(true);
    const selectedIds = run.scene.appState.selectedElementIds as Record<string, boolean>;
    expect(selectedIds[originalId]).toBe(true);
    for (const el of run.scene.elements) {
      if (el.customData?.ileBreakdown) expect(selectedIds[el.id]).toBeFalsy();
    }
    expect(liveText(run.scene).some((line) => line.includes("First clause"))).toBe(true);
    expect(liveText(run.scene).some((line) => line.includes("Second clause"))).toBe(true);
  });

  it("Concepts asks XAI and fans named concepts without selecting them", () => {
    const source = "Last resort requires every peaceful option before force.";
    const free = convertToExcalidrawElements([{ type: "text", text: source, x: 40, y: 80 }]);
    const originalId = free[0]!.id;
    const asked = runUnsysCanvasCommand({
      action: "concepts",
      scene: sceneOf(free),
      selectedElements: free,
    });
    expect(asked.changed).toBe(false);
    expect(asked.ask).toEqual({ kind: "concepts", prompt: "Concepts" });
    const fanned = applyUnsysCanvasAskReply({
      kind: "concepts",
      live: asked.scene,
      selectedElements: asked.selected,
      payload: { text: "Last resort\nPeaceful options\nForce" },
    });
    expect(fanned.elements.some((el) => el.id === originalId && !el.isDeleted)).toBe(true);
    expect(
      fanned.elements.filter(
        (el) =>
          el.customData?.ileConcepts && el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body",
      ).length,
    ).toBe(3);
    const conceptArrows = fanned.elements.filter(
      (el) => el.type === "arrow" && el.customData?.ileConcepts,
    );
    const conceptBrackets = fanned.elements.filter(
      (el) => el.type === "line" && el.customData?.[UNSYS_CANVAS_FAN_BRACKET_KEY],
    );
    expect(conceptArrows).toHaveLength(1);
    expect(conceptBrackets).toHaveLength(1);
    expect(conceptArrows[0]!.points?.[0]).toEqual([0, 0]);
    expect(conceptBrackets[0]!.points?.[0]).toEqual([0, 0]);
    expect(conceptArrows[0]!.endArrowhead).toBe(UNSYS_CANVAS_END_ARROWHEAD);
    expect(liveText(fanned).some((line) => line.includes("Peaceful options"))).toBe(true);
    const selectedIds = fanned.appState.selectedElementIds as Record<string, boolean>;
    expect(selectedIds[originalId]).toBe(true);
    for (const el of fanned.elements) {
      if (el.customData?.ileConcepts) expect(selectedIds[el.id]).toBeFalsy();
    }
  });

  it("only Refactor replaces the selection; other commands keep selected ids", () => {
    expect(UNSYS_CANVAS_COMMANDS.find((command) => command.id === "simplify")?.replacesSelection).toBe(
      false,
    );
    expect(UNSYS_CANVAS_COMMANDS.find((command) => command.id === "refactor")?.replacesSelection).toBe(
      true,
    );
    expect(unsysCanvasCommandReplacesSelection("simplify")).toBe(false);
    expect(unsysCanvasCommandReplacesSelection("breakdown")).toBe(false);
    expect(unsysCanvasCommandReplacesSelection("concepts")).toBe(false);
    expect(unsysCanvasCommandReplacesSelection("draw")).toBe(false);
    expect(unsysCanvasCommandReplacesSelection("pretty")).toBe(false);
    expect(unsysCanvasCommandReplacesSelection("refactor")).toBe(true);
    expect(
      unsysCanvasCommandsFor(null, [
        { id: "host-wipe", label: "Wipe", replacesSelection: true },
      ]).find((command) => command.id === "host-wipe")?.replacesSelection,
    ).toBe(false);
    expect(UNSYS_CANVAS_COMMANDS.find((command) => command.id === "simplify")?.tooltip).not.toMatch(
      /replace/i,
    );
    expect(unsysCanvasCommandDraft("/simplify").exactId).toBe("simplify");
    expect(unsysCanvasCommandDraft("/pretty").exactId).toBe("pretty");
  });

  it("Simplify keeps the original marks and places a rewrite beside them", () => {
    const source = "Last resort";
    const free = convertToExcalidrawElements([{ type: "text", text: source, x: 40, y: 80 }]);
    const originalId = free[0]!.id;
    const asked = runUnsysCanvasCommand({
      action: "simplify",
      scene: sceneOf(free),
      selectedElements: free,
    });
    expect(asked.changed).toBe(false);
    expect(asked.ask).toEqual({ kind: "simplify", prompt: "Simplify" });
    expect(asked.scene.elements.some((el) => el.id === originalId && !el.isDeleted)).toBe(true);
    const placed = applyUnsysCanvasAskReply({
      kind: "simplify",
      live: asked.scene,
      selectedElements: asked.selected,
      payload: {
        text: "Last resort is using force only after every peaceful option is exhausted.",
      },
    });
    expect(placed.elements.some((el) => el.id === originalId && !el.isDeleted)).toBe(true);
    expect(placed.elements.length).toBeGreaterThan(asked.scene.elements.length);
    expect(
      placed.elements.filter(
        (el) =>
          el.customData?.ileSimplify && el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body",
      ).length,
    ).toBe(1);
    expect(placed.elements.some((el) => el.type === "arrow" && el.customData?.ileSimplify)).toBe(
      true,
    );
    expect(
      liveText(placed).some((line) => line.includes("every peaceful option")),
    ).toBe(true);
    const original = placed.elements.find((el) => el.id === originalId)!;
    const rewrite = placed.elements.find(
      (el) => el.customData?.ileSimplify && el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body",
    )!;
    expect(Number(rewrite.x)).toBeGreaterThan(Number(original.x) + Number(original.width || 0));
    const prompt = buildUnsysCanvasSimplifyUserMessage({ selectedElements: free });
    expect(prompt).toMatch(/make the meaning plain/i);
    expect(prompt).toMatch(/shorter, plainer/i);
    expect(prompt).toContain("Last resort");
  });

  it("Simplify, Do/run, and Refactor ask XAI, and replies always land on the board", () => {
    const text = convertToExcalidrawElements([
      {
        type: "text",
        text: "The gravitational force is inversely proportional to the square of the distance.",
        x: 12,
        y: 24,
      },
    ]);
    const board = sceneOf(text);

    const simplify = runUnsysCanvasCommand({
      action: "simplify",
      scene: board,
      selectedElements: text,
    });
    expect(simplify.changed).toBe(false);
    expect(simplify.scene.elements.some((el) => el.id === text[0]!.id && !el.isDeleted)).toBe(true);
    expect(simplify.ask).toEqual({ kind: "simplify", prompt: "Simplify" });
    const simplified = applyUnsysCanvasAskReply({
      kind: "simplify",
      live: simplify.scene,
      selectedElements: simplify.selected,
      payload: { text: "Gravity gets weaker as distance grows." },
    });
    expect(unsysCanvasSceneVisiblyChanged(simplify.scene, simplified)).toBe(true);
    expect(liveText(simplified).some((line) => line.includes("weaker"))).toBe(true);
    expect(simplified.elements.some((el) => el.id === text[0]!.id && !el.isDeleted)).toBe(true);

    const draw = runUnsysCanvasCommand({
      action: "draw",
      scene: board,
      selectedElements: text,
    });
    expect(draw.changed).toBe(false);
    expect(draw.ask?.kind).toBe("draw");
    expect(draw.scene.elements.some((el) => el.id === text[0]!.id)).toBe(true);
    const drawn = applyUnsysCanvasAskReply({
      kind: "draw",
      live: board,
      selectedElements: text,
      payload: { text: "The inverse-square claim holds. Name the bodies next." },
    });
    expect(liveText(drawn).some((line) => line.includes("inverse-square"))).toBe(true);
    expect(drawn.elements.some((el) => el.id === text[0]!.id && !el.isDeleted)).toBe(true);

    const refactor = runUnsysCanvasCommand({
      action: "refactor",
      scene: board,
      selectedElements: text,
    });
    expect(refactor.changed).toBe(true);
    expect(refactor.scene.elements.some((el) => el.id === text[0]!.id)).toBe(false);
    expect(refactor.ask).toEqual({ kind: "refactor", prompt: "Refactor" });

    const refactored = applyUnsysCanvasAskReply({
      kind: "refactor",
      live: refactor.scene,
      selectedElements: refactor.selected,
      payload: {
        text: "Gravity falls with distance squared.",
      },
    });
    expect(refactored.elements.some((el) => el.id === text[0]!.id)).toBe(false);
    expect(liveText(refactored).some((line) => line.includes("falls with distance"))).toBe(true);

    const failed = applyUnsysCanvasAskReply({
      kind: "refactor",
      live: refactor.scene,
      selectedElements: refactor.selected,
      payload: { text: "" },
    });
    expect(
      liveText(failed).some((line) => line.includes(formatUnsysCanvasUnparseableReply("refactor"))),
    ).toBe(true);
    expect(liveText(failed).join(" ")).not.toMatch(/failed\. Try again/i);
  });

  it("expands a labeled rectangle so Simplify sees the caption text", () => {
    const labeled = convertToExcalidrawElements([
      {
        type: "rectangle",
        x: 0,
        y: 0,
        width: 180,
        height: 70,
        label: { text: "Last resort requires every peaceful option first." },
      },
    ]);
    const container = labeled.find((el) => el.type === "rectangle")!;
    const expanded = expandUnsysCanvasCommandSelection(sceneOf(labeled), [container]);
    expect(expanded.some((el) => el.type === "text")).toBe(true);
    const simplify = runUnsysCanvasCommand({
      action: "simplify",
      scene: sceneOf(labeled),
      selectedElements: [container],
    });
    expect(simplify.ask?.kind).toBe("simplify");
  });

  it("Pretty keeps the original marks and places a tidied copy beside them", () => {
    const source = "force gravity distance inverse square";
    const free = convertToExcalidrawElements([{ type: "text", text: source, x: 40, y: 80 }]);
    const originalId = free[0]!.id;
    const asked = runUnsysCanvasCommand({
      action: "pretty",
      scene: sceneOf(free),
      selectedElements: free,
    });
    expect(asked.changed).toBe(false);
    expect(asked.ask).toEqual({ kind: "pretty", prompt: "Pretty" });
    expect(asked.scene.elements.some((el) => el.id === originalId && !el.isDeleted)).toBe(true);
    const placed = applyUnsysCanvasAskReply({
      kind: "pretty",
      live: asked.scene,
      selectedElements: asked.selected,
      // Prose and shapes from a model are ignored: Pretty never adds content.
      payload: {
        text: "Inverse square\n\n- Force falls with distance squared\n- Gravity is the example",
      },
    });
    expect(placed.elements.some((el) => el.id === originalId && !el.isDeleted)).toBe(true);
    const copies = placed.elements.filter((el) => el.customData?.ilePretty && el.type === "text");
    expect(copies.map((el) => el.originalText)).toEqual([source]);
    expect(liveText(placed).join(" ")).not.toMatch(/Inverse square|Force falls/);
    expect(placed.elements.some((el) => el.type === "arrow" && el.customData?.ilePretty)).toBe(true);
    const original = placed.elements.find((el) => el.id === originalId)!;
    const rewrite = copies[0]!;
    expect(Number(rewrite.x)).toBeGreaterThan(Number(original.x) + Number(original.width || 0));
    const prompt = buildUnsysCanvasPrettyUserMessage({ selectedElements: free });
    expect(prompt).toMatch(/Tidy the wording/i);
    expect(prompt).toMatch(/Do not add marks, titles, labels or notes/i);
    expect(prompt).not.toMatch(/container or frame/i);
    expect(prompt).not.toMatch(/deleted and replaced/i);
  });
});
