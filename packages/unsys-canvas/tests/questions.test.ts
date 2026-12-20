import { describe, expect, it } from "vitest";
import {
  applyUnsysCanvasAskReply,
  BOARD_INSTRUCTION_NOTE_KEY,
  buildUnsysCanvasQuestionsUserMessage,
  convertToExcalidrawElements,
  parseUnsysCanvasQuestions,
  placeUnsysCanvasQuestionCards,
  runUnsysCanvasCommand,
  serializeUnsysCanvasScene,
  unsysCanvasPositiveAreaOverlap,
  type UnsysCanvasElement,
} from "@/lib/work-canvas/work-canvas";

function sceneOf(elements: UnsysCanvasElement[]) {
  return serializeUnsysCanvasScene({ elements, appState: {}, files: {} });
}

function bodyRects(elements: readonly UnsysCanvasElement[]) {
  return elements
    .filter(
      (el) =>
        !el.isDeleted && el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body",
    )
    .map((el) => ({
      minX: Number(el.x) || 0,
      minY: Number(el.y) || 0,
      maxX: (Number(el.x) || 0) + (Number(el.width) || 0),
      maxY: (Number(el.y) || 0) + (Number(el.height) || 0),
    }));
}

describe("Questions command", () => {
  it("asks the model for three follow-up questions", () => {
    const selected = convertToExcalidrawElements([
      { type: "text", text: "Why does the estimate grow with sample size?", x: 20, y: 20 },
    ]);
    const prompt = buildUnsysCanvasQuestionsUserMessage({ selectedElements: selected });
    expect(prompt).toMatch(/exactly 3/);
    expect(prompt).toMatch(/reduce uncertainty/);
    expect(prompt).toContain("sample size");
    expect(prompt).toMatch(/"questions"/);
    const run = runUnsysCanvasCommand({
      action: "questions",
      scene: sceneOf(selected),
      selectedElements: selected,
    });
    expect(run.ask).toEqual({ kind: "questions", prompt: "Questions" });
  });

  it("runs without a selection using board context", () => {
    const board = convertToExcalidrawElements([
      { type: "text", text: "The prior is too wide.", x: 0, y: 0 },
    ]);
    const prompt = buildUnsysCanvasQuestionsUserMessage({
      selectedElements: [],
      scene: sceneOf(board),
    });
    expect(prompt).toContain("Board context");
    expect(prompt).toContain("prior is too wide");
    const run = runUnsysCanvasCommand({
      action: "questions",
      scene: sceneOf(board),
      selectedElements: [],
    });
    expect(run.ask?.kind).toBe("questions");
  });

  it("parses JSON, arrays, and numbered prose into three questions", () => {
    expect(
      parseUnsysCanvasQuestions(
        JSON.stringify({
          questions: ["What is n?", "What is the prior?", "What would falsify this?"],
        }),
      ),
    ).toEqual(["What is n?", "What is the prior?", "What would falsify this?"]);
    expect(parseUnsysCanvasQuestions('["Is the mean known?", "Is variance finite?", "Is sampling iid?"]')).toEqual([
      "Is the mean known?",
      "Is variance finite?",
      "Is sampling iid?",
    ]);
    expect(
      parseUnsysCanvasQuestions("1. What bound holds?\n2. Which assumption fails first?\n3. What data would change this?"),
    ).toHaveLength(3);
  });

  it("places three non-overlapping question cards", () => {
    const selected = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 120, height: 80, label: { text: "Estimate theta" } },
    ]);
    const scene = sceneOf(selected);
    const questions = ["What is the likelihood?", "What prior is assumed?", "What would change the estimate?"];
    const placed = placeUnsysCanvasQuestionCards(scene, selected, questions);
    const bodies = bodyRects(placed.parts.length ? placed.parts : placed.scene.elements);
    expect(bodies.length).toBe(3);
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        expect(unsysCanvasPositiveAreaOverlap(bodies[i]!, bodies[j]!)).toBe(false);
      }
    }
    const applied = applyUnsysCanvasAskReply({
      kind: "questions",
      live: scene,
      selectedElements: selected,
      payload: { raw: JSON.stringify({ questions }), text: "" },
    });
    const texts = applied.elements
      .filter((el) => el.type === "text" && !el.isDeleted)
      .map((el) => String(el.originalText || el.text || ""));
    expect(texts.some((line) => line.includes("likelihood"))).toBe(true);
    expect(texts.some((line) => line.includes("prior"))).toBe(true);
  });
});
