import { afterEach, describe, expect, it } from "vitest";
import { handleCanvasChat } from "@/lib/canvas-chat";
import { setChatForTests } from "@/lib/ai/chat";

afterEach(() => {
  setChatForTests(null);
  delete process.env.XAI_API_KEY;
  delete process.env.AI_API_KEY;
});

describe("canvas-chat route", () => {
  it("returns a non-success JSON body when no key is configured", async () => {
    const response = await handleCanvasChat(
      new Request("http://localhost/api/canvas-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thought: "Simplify this" }),
      }),
    );
    expect(response.ok).toBe(false);
    expect(response.status).toBe(401);
    const body = (await response.json()) as { error?: { message?: string } };
    expect(body.error?.message).toMatch(/API key/i);
  });

  it("applies a stubbed chat completion into a parseable canvas turn", async () => {
    setChatForTests({
      complete: async () => ({
        success: true,
        data: JSON.stringify({ text: "Gravity gets weaker as distance grows." }),
      }),
      completeJson: async () => ({
        success: true,
        data: { text: "Gravity gets weaker as distance grows." },
      }),
    });
    const response = await handleCanvasChat(
      new Request("http://localhost/api/canvas-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-ai-api-key": "test-key",
        },
        body: JSON.stringify({
          thought: "Simplify",
          canvasAskKind: "simplify",
        }),
      }),
    );
    expect(response.ok).toBe(true);
    const body = (await response.json()) as {
      message?: string;
      raw?: string;
      canvasElements?: unknown[];
    };
    expect(body.message).toMatch(/weaker/i);
    expect(typeof body.raw).toBe("string");
    expect(Array.isArray(body.canvasElements)).toBe(true);
  });

  it("rejects unknown command ids even when a key is present", async () => {
    const response = await handleCanvasChat(
      new Request("http://localhost/api/canvas-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-ai-api-key": "test-key",
        },
        body: JSON.stringify({
          commandId: "wipe-everything",
          context: { selectedElements: [] },
        }),
      }),
    );
    expect(response.ok).toBe(false);
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error?: { message?: string } };
    expect(body.error?.message).toMatch(/Unknown command id/i);
  });
});
