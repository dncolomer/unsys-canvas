import { describe, expect, it } from "vitest";
import {
  applyUnsysCanvasAskReply,
  applyUnsysCanvasCommandErrorNotice,
  convertToExcalidrawElements,
  createUnsysCanvasXaiBrowserRunner,
  formatUnsysCanvasCommandError,
  formatUnsysCanvasUnparseableReply,
  runUnsysCanvasModelAsk,
  serializeUnsysCanvasScene,
  type UnsysCanvasElement,
  type UnsysCanvasRunModel,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas";

function sceneOf(elements: UnsysCanvasElement[]): UnsysCanvasScene {
  return serializeUnsysCanvasScene({ elements, appState: {}, files: {} });
}

function liveText(scene: UnsysCanvasScene): string[] {
  return scene.elements
    .filter((el) => !el.isDeleted)
    .map((el) => String(el.originalText || el.text || "").trim())
    .filter(Boolean);
}

describe("command model errors", () => {
  it("names the API and a 401 so the learner can check the xAI key", () => {
    expect(formatUnsysCanvasCommandError(new Error("the xAI API returned 401"), { commandId: "questions" })).toBe(
      "Questions couldn't run: the xAI API returned 401. Check the API key.",
    );
    expect(formatUnsysCanvasCommandError(new Error("Canvas model failed (401)"), { commandId: "questions" })).toBe(
      "Questions couldn't run: the xAI API returned 401. Check the API key.",
    );
    expect(formatUnsysCanvasCommandError(new Error("Unauthorized"), { commandId: "simplify" })).toBe(
      "Simplify couldn't run: the xAI API returned 401. Check the API key.",
    );
    expect(formatUnsysCanvasCommandError(new Error("No xAI API key."), { commandId: "questions" })).toBe(
      "Questions couldn't run: no xAI API key. Check the API key.",
    );
    expect(formatUnsysCanvasCommandError(new Error("the xAI API returned 429"), { commandId: "draw" })).toMatch(
      /Do\/run couldn't run: the xAI API returned 429/,
    );
    expect(formatUnsysCanvasCommandError(new Error("The operation was aborted"), { commandId: "questions" })).toBe(
      "Questions couldn't run: the xAI API timed out.",
    );
    expect(formatUnsysCanvasCommandError(new Error("Canvas chat returned an empty reply."), { commandId: "questions" })).toBe(
      formatUnsysCanvasUnparseableReply("questions"),
    );
    expect(formatUnsysCanvasUnparseableReply("questions")).toBe(
      "Questions couldn't use the model reply because it wasn't valid.",
    );
  });

  it("Questions success keeps the marks and adds no failure message", async () => {
    const source = convertToExcalidrawElements([
      { type: "text", text: "Why does variance shrink?", x: 40, y: 80 },
    ]);
    const live = sceneOf(source);
    const runModel: UnsysCanvasRunModel = async (request) => {
      expect(request.commandId).toBe("questions");
      expect(request.messages.some((message) => message.role === "system")).toBe(true);
      return {
        text: JSON.stringify({
          questions: ["What is n?", "What is the prior?", "What would falsify this?"],
        }),
      };
    };
    const reply = await runUnsysCanvasModelAsk(runModel, {
      commandId: "questions",
      scene: live,
      selectedElements: source,
      prompt: "Questions",
    });
    const placed = applyUnsysCanvasAskReply({
      kind: "questions",
      live,
      selectedElements: source,
      payload: reply,
    });
    expect(placed.elements.some((el) => el.id === source[0]!.id && !el.isDeleted)).toBe(true);
    expect(liveText(placed).some((line) => line.includes("What is n?"))).toBe(true);
    expect(liveText(placed).join(" ")).not.toMatch(/couldn't run|wasn't valid|failed\. Try again/i);
  });

  it("API failures and unparseable replies show a plain notice", async () => {
    const source = convertToExcalidrawElements([{ type: "text", text: "a messy note", x: 0, y: 0 }]);
    const live = sceneOf(source);

    const failing: UnsysCanvasRunModel = async () => {
      throw new Error("Canvas model failed (401)");
    };
    await expect(
      runUnsysCanvasModelAsk(failing, {
        commandId: "questions",
        scene: live,
        selectedElements: source,
        prompt: "Questions",
      }),
    ).rejects.toThrow(/401/);
    const apiNotice = formatUnsysCanvasCommandError(new Error("Canvas model failed (401)"), {
      commandId: "questions",
    });
    const failed = applyUnsysCanvasCommandErrorNotice({ live, message: apiNotice });
    expect(liveText(failed).some((line) => line.includes(apiNotice))).toBe(true);
    expect(failed.elements.some((el) => el.id === source[0]!.id && !el.isDeleted)).toBe(true);

    const empty: UnsysCanvasRunModel = async () => ({ text: "not-json and no note" });
    const unparsed = await runUnsysCanvasModelAsk(empty, {
      commandId: "questions",
      scene: live,
      selectedElements: source,
      prompt: "Questions",
    });
    const noticed = applyUnsysCanvasAskReply({
      kind: "questions",
      live,
      selectedElements: source,
      payload: unparsed,
    });
    expect(liveText(noticed).join(" ")).not.toMatch(/failed\. Try again/i);
  });

  it("the xAI runner surfaces HTTP status and key errors", async () => {
    const run401 = createUnsysCanvasXaiBrowserRunner({
      getApiKey: () => "sk-test",
      fetch: (async () =>
        new Response(JSON.stringify({ error: { message: "Incorrect API key" } }), {
          status: 401,
        })) as typeof fetch,
    });
    await expect(
      run401({
        commandId: "questions",
        messages: [{ role: "user", content: "Questions" }],
        responseFormat: "json",
        maxTokens: 100,
        timeoutMs: 1000,
        context: { selectedElements: [] },
      }),
    ).rejects.toThrow(/xAI API returned 401/i);

    const runEmptyKey = createUnsysCanvasXaiBrowserRunner({
      getApiKey: () => "",
      fetch: (async () => new Response("{}", { status: 200 })) as typeof fetch,
    });
    await expect(
      runEmptyKey({
        commandId: "questions",
        messages: [{ role: "user", content: "Questions" }],
        responseFormat: "json",
        maxTokens: 100,
        timeoutMs: 1000,
        context: { selectedElements: [] },
      }),
    ).rejects.toThrow(/No xAI API key/i);
  });
});
