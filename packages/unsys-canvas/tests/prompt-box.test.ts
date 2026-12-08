import { describe, expect, it } from "vitest";
import {
  convertToExcalidrawElements,
  placeUnsysCanvasPromptTurn,
  readUnsysCanvasKeepQuestionOnCanvas,
  serializeUnsysCanvasScene,
  unsysCanvasPromptContext,
  unsysCanvasPromptPlacement,
  writeUnsysCanvasKeepQuestionOnCanvas,
  UNSYS_CANVAS_KEEP_QUESTION_STORAGE_KEY,
  UNSYS_CANVAS_PROMPT_BOARD_CHIP,
  UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas";
import { readExcalidrawSurface, readRepo } from "./helpers/surface-source";

function sceneOf(elements: UnsysCanvasElement[], appState: Record<string, unknown> = {}): UnsysCanvasScene {
  return serializeUnsysCanvasScene({ elements, appState, files: {} });
}

function bindingId(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const id = (raw as { elementId?: unknown }).elementId;
  return typeof id === "string" ? id : null;
}

describe("prompt context chip", () => {
  it("names a single selected item, counts several, and falls back to the board", () => {
    const [one] = convertToExcalidrawElements([{ type: "text", text: "Newton's first law", x: 0, y: 0 }]);
    expect(unsysCanvasPromptContext([one!])).toEqual(
      expect.objectContaining({ kind: "selection", label: "Newton's first law" }),
    );
    const labeled = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 120, height: 50, label: { text: "Force" } },
    ]);
    expect(unsysCanvasPromptContext(labeled).label).toBe("Force");
    expect(unsysCanvasPromptContext(labeled).kind).toBe("selection");
    const many = convertToExcalidrawElements([
      { type: "text", text: "a", x: 0, y: 0 },
      { type: "text", text: "b", x: 40, y: 0 },
      { type: "text", text: "c", x: 80, y: 0 },
    ]);
    expect(unsysCanvasPromptContext(many).label).toBe("Asking about 3 items");
    expect(unsysCanvasPromptContext([]).label).toBe(UNSYS_CANVAS_PROMPT_BOARD_CHIP);
    expect(unsysCanvasPromptContext([]).kind).toBe("board");
  });
});

describe("prompt answer placement", () => {
  const box = { width: 200, height: 80 };

  it("places to the right of the selection when that slot is free", () => {
    const [mark] = convertToExcalidrawElements([
      { type: "rectangle", x: 40, y: 20, width: 100, height: 60 },
    ]);
    const placed = unsysCanvasPromptPlacement({
      selection: [mark!],
      box,
      obstacles: [mark!],
    });
    expect(placed.slot).toBe("right");
    expect(placed.x).toBeGreaterThan(mark!.x + mark!.width);
    expect(placed.y).toBe(mark!.y);
  });

  it("places below the selection when the right is blocked", () => {
    const [mark, blocker] = convertToExcalidrawElements([
      { type: "rectangle", x: 40, y: 20, width: 100, height: 60 },
      { type: "rectangle", x: 168, y: 20, width: 220, height: 90 },
    ]);
    const placed = unsysCanvasPromptPlacement({
      selection: [mark!],
      box,
      obstacles: [mark!, blocker!],
    });
    expect(placed.slot).toBe("below");
    expect(placed.y).toBeGreaterThan(mark!.y + mark!.height);
  });

  it("places at the viewport center when nothing is selected", () => {
    const placed = unsysCanvasPromptPlacement({
      selection: [],
      box,
      obstacles: [],
      viewportCenter: { x: 400, y: 300 },
    });
    expect(placed.slot).toBe("center");
    expect(placed.x).toBe(300);
    expect(placed.y).toBe(260);
  });
});

describe("keep question on canvas", () => {
  it("defaults to on and remembers the choice", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    expect(readUnsysCanvasKeepQuestionOnCanvas(storage)).toBe(true);
    writeUnsysCanvasKeepQuestionOnCanvas(false, storage);
    expect(store.get(UNSYS_CANVAS_KEEP_QUESTION_STORAGE_KEY)).toBe("0");
    expect(readUnsysCanvasKeepQuestionOnCanvas(storage)).toBe(false);
    writeUnsysCanvasKeepQuestionOnCanvas(true, storage);
    expect(readUnsysCanvasKeepQuestionOnCanvas(storage)).toBe(true);
  });

  it("binds selection → question → answer when the checkbox is on, and only the answer when it is off", () => {
    const selected = convertToExcalidrawElements([
      { type: "rectangle", x: 20, y: 20, width: 120, height: 50 },
    ]);
    const withQuestion = placeUnsysCanvasPromptTurn({
      scene: sceneOf(selected),
      question: "What is force?",
      answer: "Mass times acceleration.",
      selectedElements: selected,
      keepQuestion: true,
    });
    expect(withQuestion.questionHost).toBeTruthy();
    expect(withQuestion.answerHost).toBeTruthy();
    const arrowsOn = withQuestion.scene.elements.filter(
      (el) => el.type === "arrow" && el.customData?.[UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY] === "arrow",
    );
    expect(arrowsOn).toHaveLength(2);
    expect(arrowsOn.some((el) => bindingId(el.startBinding) === selected[0]!.id)).toBe(true);
    expect(arrowsOn.some((el) => bindingId(el.endBinding) === withQuestion.questionHost?.id)).toBe(true);
    expect(arrowsOn.some((el) => bindingId(el.startBinding) === withQuestion.questionHost?.id)).toBe(true);
    expect(arrowsOn.some((el) => bindingId(el.endBinding) === withQuestion.answerHost?.id)).toBe(true);
    expect(withQuestion.slots.answer).toMatch(/right|below/);

    const answerOnly = placeUnsysCanvasPromptTurn({
      scene: sceneOf(selected),
      question: "What is force?",
      answer: "Mass times acceleration.",
      selectedElements: selected,
      keepQuestion: false,
    });
    expect(answerOnly.questionHost).toBeNull();
    expect(answerOnly.answerHost).toBeTruthy();
    const arrowsOff = answerOnly.scene.elements.filter(
      (el) => el.type === "arrow" && el.customData?.[UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY] === "arrow",
    );
    expect(arrowsOff).toHaveLength(1);
    expect(bindingId(arrowsOff[0]!.startBinding)).toBe(selected[0]!.id);
    expect(bindingId(arrowsOff[0]!.endBinding)).toBe(answerOnly.answerHost?.id);
    expect(
      answerOnly.scene.elements.some(
        (el) => el.customData?.[UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY] === "question",
      ),
    ).toBe(false);
  });
});

describe("prompt box chrome", () => {
  it("docks one Run in the persistent box and keeps Dictate off the rail", () => {
    const surface = readExcalidrawSurface();
    expect(surface).toContain("data-unsys-canvas-prompt");
    expect(surface).toContain("data-unsys-canvas-prompt-run");
    expect(surface).toContain("UNSYS_CANVAS_KEEP_QUESTION_LABEL");
    expect(surface).toContain("placeUnsysCanvasPromptAnswer");
    expect(readRepo("lib/work-canvas/work-canvas-prompt.ts")).toContain(
      'export const UNSYS_CANVAS_KEEP_QUESTION_LABEL = "Keep question on canvas"',
    );
    const guide = readRepo("components/session-view/session-guide-panel.tsx");
    expect(guide).not.toContain("UnsysCanvasDictateButton");
    expect(guide).not.toContain('command.id === "draw" && dictating');
    expect(surface.match(/data-unsys-canvas-prompt-run/g)?.length).toBe(1);
    const composer = readRepo("components/excalidraw-canvas/canvas-prompt-composer.tsx");
    expect(composer).not.toContain("data-unsys-canvas-canvas-dictate-run");
    expect(composer).toContain("UNSYS_CANVAS_PROMPT_RUN_LABEL");
    expect(composer).toContain("data-unsys-canvas-prompt-keep");
    const chipAt = composer.indexOf("data-unsys-canvas-prompt-chip");
    const formAt = composer.indexOf("<form");
    const inputAt = composer.indexOf("data-unsys-canvas-prompt-input");
    const runAt = composer.indexOf("data-unsys-canvas-prompt-run");
    const keepAt = composer.indexOf("data-unsys-canvas-prompt-keep");
    expect(chipAt).toBeGreaterThan(-1);
    expect(formAt).toBeGreaterThan(chipAt);
    expect(inputAt).toBeGreaterThan(formAt);
    expect(runAt).toBeGreaterThan(inputAt);
    expect(keepAt).toBeGreaterThan(runAt);
    expect(composer).toContain("bottom-full left-0");
    expect(composer).toContain("block min-h-9 w-full");
    expect(composer).toContain("max-w-2xl");
    expect(composer).toContain("data-unsys-canvas-prompt-dock");
    expect(composer).toContain("dockStart");
    const bar = readRepo("components/excalidraw-canvas/canvas-prompt-bar.tsx");
    expect(bar).toContain("WorkCanvasMinimapToggle");
    expect(bar).toContain("WorkCanvasBookmarkButton");
    const canvas = readRepo("components/ExcalidrawCanvas.tsx");
    expect(canvas).not.toContain("WorkCanvasBookmarkButton");
    expect(canvas).not.toContain("left-[17rem]");
    const minimap = readRepo("components/excalidraw-canvas/work-canvas-minimap-chrome.tsx");
    expect(minimap).toContain("data-unsys-canvas-minimap-toggle");
    expect(minimap).not.toContain("left-56");
    expect(minimap).not.toContain("data-unsys-canvas-minimap-bookmarks");
    const theme = readRepo("styles/excalidraw-theme.css");
    expect(theme).toContain(".minimap-toggle-button");
    expect(theme).toContain("display: none !important");
    expect(minimap).toContain("position: fixed !important");
    expect(minimap).toContain("inset-inline-start:");
    expect(minimap).toContain("[data-unsys-canvas-prompt-frame]");
    expect(composer).toContain("data-unsys-canvas-prompt-frame");
  });
});
