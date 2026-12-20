import { describe, expect, it } from "vitest";
import {
  applyUnsysCanvasTurnToWorkCanvas,
  convertToExcalidrawElements,
  emptyUnsysCanvasScene,
  unsysCanvasApplyFocusLatestView,
  unsysCanvasCaptureFocusLatestOpacities,
  unsysCanvasCommandDraft,
  unsysCanvasCommandsFor,
  unsysCanvasElementIsGenerated,
  unsysCanvasFocusLatestIdSet,
  unsysCanvasLatestGeneratedIds,
  unsysCanvasRestoreFocusLatestView,
  unsysCanvasSearchEntries,
  type UnsysCanvasElement,
} from "@/lib/work-canvas/work-canvas";
import { UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY } from "@/lib/work-canvas/work-canvas-prompt";
import { readExcalidrawSurface, readRepo } from "./helpers/surface-source";

function live(elements: readonly UnsysCanvasElement[]) {
  return elements.filter((el) => el && !el.isDeleted);
}

describe("focus latest generated filter", () => {
  it("is empty when the board has no generated marks", () => {
    const user = convertToExcalidrawElements([{ type: "text", text: "learner note", x: 0, y: 0 }]);
    expect(unsysCanvasLatestGeneratedIds(user)).toEqual([]);
    expect(unsysCanvasElementIsGenerated(user[0]!)).toBe(false);
  });

  it("keeps every piece of the latest reply turn and hides older turns", () => {
    const first = applyUnsysCanvasTurnToWorkCanvas(emptyUnsysCanvasScene(), {
      text: "First reply is short.",
      turnId: "turn-a",
    });
    const second = applyUnsysCanvasTurnToWorkCanvas(first, {
      text: [
        "The derivative measures how fast a function changes at a point, and it is the slope of the tangent line there.",
        "For a power function the rule is short:",
        "$$\\frac{d}{dx} x^n = n x^{n-1}$$",
        "- Constant factors stay outside.\n- Sums split term by term.",
      ].join("\n\n"),
      turnId: "turn-b",
    });
    const focused = unsysCanvasFocusLatestIdSet(second.elements);
    expect(focused.size).toBeGreaterThan(1);
    const firstIds = first.elements.filter((el) => !el.isDeleted).map((el) => el.id);
    for (const id of firstIds) expect(focused.has(id)).toBe(false);
    const latestTurn = live(second.elements).filter((el) => el.customData?.turnId === "turn-b");
    expect(latestTurn.length).toBeGreaterThan(1);
    for (const el of latestTurn) expect(focused.has(el.id)).toBe(true);
  });

  it("treats a prompt answer as generated and ignores the question", () => {
    const question = convertToExcalidrawElements([
      {
        type: "text",
        text: "What is force?",
        x: 0,
        y: 0,
        customData: { [UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY]: "question", turnId: "prompt-1" },
      },
    ]);
    const answer = convertToExcalidrawElements([
      {
        type: "text",
        text: "Force is a push or a pull.",
        x: 120,
        y: 0,
        customData: { [UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY]: "answer", turnId: "prompt-1" },
      },
    ]);
    const scene = [...question, ...answer];
    expect(unsysCanvasElementIsGenerated(question[0]!)).toBe(false);
    expect(unsysCanvasElementIsGenerated(answer[0]!)).toBe(true);
    expect(unsysCanvasLatestGeneratedIds(scene)).toEqual([answer[0]!.id]);
  });

  it("hides older marks at render time and restores original opacities for persist", () => {
    const user = convertToExcalidrawElements([{ type: "rectangle", x: 0, y: 0, width: 40, height: 20 }]);
    user[0]!.opacity = 80;
    const reply = applyUnsysCanvasTurnToWorkCanvas(
      { elements: user, appState: {}, files: {} },
      { text: "Latest note.", turnId: "turn-z" },
    );
    const focused = unsysCanvasFocusLatestIdSet(reply.elements);
    const snapshot = unsysCanvasCaptureFocusLatestOpacities(reply.elements);
    const viewed = unsysCanvasApplyFocusLatestView(reply.elements, focused);
    const hidden = viewed.find((el) => el.id === user[0]!.id)!;
    const shown = viewed.filter((el) => focused.has(el.id) && !el.isDeleted);
    expect(hidden.opacity).toBe(0);
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.every((el) => el.opacity !== 0 || focused.has(el.id))).toBe(true);
    const restored = unsysCanvasRestoreFocusLatestView(viewed, snapshot);
    expect(restored.find((el) => el.id === user[0]!.id)?.opacity).toBe(80);
    for (const el of restored) {
      expect(el.customData).toEqual(reply.elements.find((item) => item.id === el.id)?.customData);
    }
  });

  it("moves focus to a newer turn when one is added", () => {
    const first = applyUnsysCanvasTurnToWorkCanvas(emptyUnsysCanvasScene(), {
      text: "Older.",
      turnId: "t-old",
    });
    const second = applyUnsysCanvasTurnToWorkCanvas(first, { text: "Newer.", turnId: "t-new" });
    const firstFocus = unsysCanvasLatestGeneratedIds(first.elements);
    const secondFocus = unsysCanvasLatestGeneratedIds(second.elements);
    expect(firstFocus.some((id) => first.elements.some((el) => el.id === id && el.customData?.turnId === "t-old"))).toBe(
      true,
    );
    expect(secondFocus.some((id) => second.elements.some((el) => el.id === id && el.customData?.turnId === "t-new"))).toBe(
      true,
    );
    expect(secondFocus.some((id) => firstFocus.includes(id))).toBe(false);
  });
});

describe("focus latest command catalog", () => {
  it("is in unsysCanvasCommandsFor and command search", () => {
    const catalog = unsysCanvasCommandsFor();
    const command = catalog.find((row) => row.id === "focus-latest");
    expect(command?.label).toBe("Latest");
    expect(command?.needsSelection).toBe(false);
    expect(command?.shortcut).toBe("g");
    expect(command?.slash).toBe("focus");
    const hits = unsysCanvasSearchEntries({ query: "latest" });
    expect(hits.some((row) => row.commandId === "focus-latest")).toBe(true);
    expect(unsysCanvasCommandDraft("/focus").exactId).toBe("focus-latest");
    expect(unsysCanvasCommandDraft("/latest").exactId).toBe("focus-latest");
  });

  it("wires a sidebar toggle, chip, and palette through the board surface", () => {
    const surface = readExcalidrawSurface();
    expect(surface).toContain("focus-latest");
    expect(surface).toContain("data-unsys-canvas-focus-latest-chip");
    expect(surface).toContain("stripForPersist");
    expect(surface).not.toMatch(/openLesson|openlesson/i);
    const tools = readRepo("components/session-view/work-canvas-board-tools.tsx");
    expect(tools).not.toContain("data-unsys-canvas-focus-latest-toggle");
    const guide = readRepo("components/session-view/session-guide-panel.tsx");
    expect(guide).toContain('command.id === "focus-latest"');
    expect(guide).toContain("data-unsys-canvas-command={command.id}");
  });
});
