import { describe, expect, it } from "vitest";
import {
  parseUnsysCanvasStyle,
  unsysCanvasSidebarStyleCssVars,
  DEFAULT_UNSYS_CANVAS_BOARD_STYLE,
} from "../src/lib/canvas-style";
import { assertOnAsk, assertCanvasModel } from "../src/lib/require-onask";
import { readRepo } from "./helpers/surface-source";

describe("style application", () => {
  it("fills defaults and emits CSS variables plus wash image", () => {
    const style = parseUnsysCanvasStyle({
      tokens: { accent: "#ff00aa" },
      backgroundImage: "https://example.test/still.jpg",
      canvas: { zenMode: false },
    });
    expect(style.tokens.background).toBe("#000000");
    expect(style.tokens.accent).toBe("#ff00aa");
    expect(style.canvas.background).toBe(DEFAULT_UNSYS_CANVAS_BOARD_STYLE.background);
    expect(style.canvas.zenMode).toBe(false);
    expect(style.canvas.gridMode).toBe(true);
    const vars = unsysCanvasSidebarStyleCssVars(style);
    expect(vars["--unsys-canvas-sidebar-accent"]).toBe("#ff00aa");
    expect(vars["--unsys-canvas-sidebar-bg"]).toBe("#000000");
    expect(vars["--unsys-canvas-sidebar-wash"]).toBe("url(https://example.test/still.jpg)");
    const host = readRepo("UnsysCanvas.tsx");
    expect(host).toContain("unsysCanvasSidebarStyleCssVars");
    expect(host).toContain("--unsys-canvas-sidebar-wash");
    expect(host).not.toContain("org");
    expect(host).not.toMatch(/supabase/i);
  });
});

describe("command chrome", () => {
  it("does not render a floating dockable command plate on the board", () => {
    const surface = readRepo("components/ExcalidrawCanvas.tsx");
    const bar = readRepo("components/excalidraw-canvas/canvas-prompt-bar.tsx");
    expect(surface + bar).not.toMatch(/command-dock/);
    expect(bar).toContain("CanvasPromptComposer");
    expect(bar).not.toMatch(/command-dock/);
    expect(readRepo("components/session-view/session-guide-panel.tsx")).toContain(
      "data-unsys-canvas-command=",
    );
  });
});

describe("onAsk is required", () => {
  it("throws when the host omits onAsk", () => {
    expect(() => assertOnAsk(undefined)).toThrow(/onAsk/);
    expect(() => assertOnAsk(async () => ({ text: "ok" }))).not.toThrow();
    expect(readRepo("UnsysCanvas.tsx")).toContain("runModel or onAsk");
    expect(readRepo("components/ExcalidrawCanvas.tsx")).toContain("does not call any LLM");
    expect(() => assertCanvasModel({})).toThrow(/runModel or onAsk/);
    expect(() => assertCanvasModel({ runModel: async () => ({ text: "ok" }) })).not.toThrow();
  });
});
