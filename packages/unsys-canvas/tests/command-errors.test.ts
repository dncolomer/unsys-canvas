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
  BOARD_INSTRUCTION_NOTE_KEY,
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
    expect(formatUnsysCanvasCommandError(new Error("the xAI API returned 401"), { commandId: "pretty" })).toBe(
      "Pretty couldn't run: the xAI API returned 401. Check the API key.",
    );
    expect(formatUnsysCanvasCommandError(new Error("Canvas model failed (401)"), { commandId: "pretty" })).toBe(
      "Pretty couldn't run: the xAI API returned 401. Check the API key.",
    );
    expect(formatUnsysCanvasCommandError(new Error("Unauthorized"), { commandId: "simplify" })).toBe(
      "Simplify couldn't run: the xAI API returned 401. Check the API key.",
    );
    expect(formatUnsysCanvasCommandError(new Error("No xAI API key."), { commandId: "pretty" })).toBe(
      "Pretty couldn't run: no xAI API key. Check the API key.",
    );
    expect(formatUnsysCanvasCommandError(new Error("the xAI API returned 429"), { commandId: "draw" })).toMatch(
      /Do\/run couldn't run: the xAI API returned 429/,
    );
    expect(formatUnsysCanvasCommandError(new Error("The operation was aborted"), { commandId: "pretty" })).toBe(
      "Pretty couldn't run: the xAI API timed out.",
    );
    expect(formatUnsysCanvasCommandError(new Error("Canvas chat returned an empty reply."), { commandId: "pretty" })).toBe(
      formatUnsysCanvasUnparseableReply("pretty"),
    );
    expect(formatUnsysCanvasUnparseableReply("pretty")).toBe(
      "Pretty couldn't use the model reply because it wasn't valid.",
    );
  });

  it("Pretty success places the note and does not add a failure message", async () => {
    const source = convertToExcalidrawElements([
      { type: "text", text: "force gravity distance inverse square", x: 40, y: 80 },
    ]);
    const live = sceneOf(source);
    const runModel: UnsysCanvasRunModel = async (request) => {
      expect(request.commandId).toBe("pretty");
      expect(request.messages.some((message) => message.role === "system")).toBe(true);
      return {
        text: JSON.stringify({
          text: "Inverse square\n\nForce falls with distance squared.",
        }),
      };
    };
    const reply = await runUnsysCanvasModelAsk(runModel, {
      commandId: "pretty",
      scene: live,
      selectedElements: source,
      prompt: "Pretty",
    });
    const placed = applyUnsysCanvasAskReply({
      kind: "pretty",
      live,
      selectedElements: source,
      payload: reply,
    });
    expect(placed.elements.some((el) => el.id === source[0]!.id && !el.isDeleted)).toBe(true);
    expect(
      placed.elements.some(
        (el) => el.customData?.ilePretty && el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body",
      ),
    ).toBe(true);
    expect(liveText(placed).join(" ")).toMatch(/Inverse square/i);
    expect(liveText(placed).join(" ")).not.toMatch(/couldn't run|wasn't valid|failed\. Try again/i);
  });

  it("Pretty API failures and unparseable replies show a plain notice, not a Pretty-styled failure box", async () => {
    const source = convertToExcalidrawElements([{ type: "text", text: "a messy note", x: 0, y: 0 }]);
    const live = sceneOf(source);

    const failing: UnsysCanvasRunModel = async () => {
      throw new Error("Canvas model failed (401)");
    };
    await expect(
      runUnsysCanvasModelAsk(failing, {
        commandId: "pretty",
        scene: live,
        selectedElements: source,
        prompt: "Pretty",
      }),
    ).rejects.toThrow(/401/);
    const apiNotice = formatUnsysCanvasCommandError(new Error("Canvas model failed (401)"), {
      commandId: "pretty",
    });
    const failed = applyUnsysCanvasCommandErrorNotice({ live, message: apiNotice });
    expect(liveText(failed).some((line) => line.includes(apiNotice))).toBe(true);
    expect(failed.elements.some((el) => el.customData?.ilePretty)).toBe(false);
    expect(failed.elements.some((el) => el.id === source[0]!.id && !el.isDeleted)).toBe(true);

    const empty: UnsysCanvasRunModel = async () => ({ text: "not-json and no note" });
    const unparsed = await runUnsysCanvasModelAsk(empty, {
      commandId: "pretty",
      scene: live,
      selectedElements: source,
      prompt: "Pretty",
    });
    const noticed = applyUnsysCanvasAskReply({
      kind: "pretty",
      live,
      selectedElements: source,
      payload: unparsed,
    });
    // Prose-only unparsed replies are still usable Pretty content when text exists.
    // A truly empty / unusable reply must not say "pretty failed. Try again."
    const blank = applyUnsysCanvasAskReply({
      kind: "pretty",
      live,
      selectedElements: source,
      payload: { text: "", elements: [], raw: "{not json" },
    });
    expect(liveText(blank).some((line) => line.includes(formatUnsysCanvasUnparseableReply("pretty")))).toBe(
      true,
    );
    expect(blank.elements.some((el) => el.customData?.ilePretty)).toBe(false);
    expect(liveText(blank).join(" ")).not.toMatch(/failed\. Try again/i);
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
        commandId: "pretty",
        messages: [{ role: "user", content: "Pretty" }],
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
        commandId: "pretty",
        messages: [{ role: "user", content: "Pretty" }],
        responseFormat: "json",
        maxTokens: 100,
        timeoutMs: 1000,
        context: { selectedElements: [] },
      }),
    ).rejects.toThrow(/No xAI API key/i);
  });
});
