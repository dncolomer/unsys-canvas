import { describe, expect, it } from "vitest";
import {
  parseUnsysCanvasStyle,
  unsysCanvasSidebarStyleCssVars,
  unsysCanvasBoardExcalidrawChrome,
  unsysCanvasResolvedTheme,
  unsysCanvasStyleForTheme,
  invertSessionCanvasColor,
  DEFAULT_UNSYS_CANVAS_BOARD_STYLE,
  DEFAULT_UNSYS_CANVAS_STYLE_TOKENS,
  UNSYS_CANVAS_DARK_BOARD_STYLE,
  UNSYS_CANVAS_LIGHT_BOARD_STYLE,
  UNSYS_CANVAS_DARK_STYLE,
  UNSYS_CANVAS_LIGHT_STYLE,
} from "../src/lib/canvas-style";
import {
  emptyUnsysCanvasScene,
  withUnsysCanvasGridAppState,
} from "../src/lib/work-canvas/work-canvas";
import { assertOnAsk, assertCanvasModel } from "../src/lib/require-onask";
import { readRepo } from "./helpers/surface-source";

describe("style application", () => {
  it("fills defaults and emits CSS variables plus wash image", () => {
    const style = parseUnsysCanvasStyle({
      tokens: { accent: "#ff00aa" },
      backgroundImage: "https://example.test/still.jpg",
      canvas: { zenMode: false },
    });
    expect(style.tokens.background).toBe(DEFAULT_UNSYS_CANVAS_STYLE_TOKENS.background);
    expect(style.tokens.accent).toBe("#ff00aa");
    expect(style.canvas.background).toBe(DEFAULT_UNSYS_CANVAS_BOARD_STYLE.background);
    expect(style.canvas.zenMode).toBe(false);
    expect(style.canvas.gridMode).toBe(false);
    expect(style.theme).toBe("dark");
    const vars = unsysCanvasSidebarStyleCssVars(style);
    expect(vars["--unsys-canvas-sidebar-accent"]).toBe("#ff00aa");
    expect(vars["--unsys-canvas-sidebar-bg"]).toBe(DEFAULT_UNSYS_CANVAS_STYLE_TOKENS.background);
    expect(vars["--unsys-canvas-sidebar-wash"]).toBe("url(https://example.test/still.jpg)");
    const host = readRepo("UnsysCanvas.tsx");
    expect(host).toContain("unsysCanvasSidebarStyleCssVars");
    expect(host).toContain("--unsys-canvas-sidebar-wash");
    expect(host).toContain("data-unsys-canvas-theme");
    expect(host).not.toContain("org");
    expect(host).not.toMatch(/supabase/i);
    expect(host).not.toMatch(/localStorage/);
    expect(host).not.toMatch(/matchMedia/);
  });
});

describe("clean board defaults", () => {
  it("opens with the grid off and keeps an explicit or stored on", () => {
    expect(DEFAULT_UNSYS_CANVAS_BOARD_STYLE.gridMode).toBe(false);
    expect(UNSYS_CANVAS_DARK_BOARD_STYLE.gridMode).toBe(false);
    expect(UNSYS_CANVAS_LIGHT_BOARD_STYLE.gridMode).toBe(false);
    expect(parseUnsysCanvasStyle({}).canvas.gridMode).toBe(false);
    expect(emptyUnsysCanvasScene().appState.gridModeEnabled).toBe(false);
    expect(withUnsysCanvasGridAppState({}).gridModeEnabled).toBe(false);
    expect(parseUnsysCanvasStyle({ canvas: { gridMode: true } }).canvas.gridMode).toBe(true);
    expect(
      unsysCanvasBoardExcalidrawChrome({ gridMode: true }, "dark").gridModeEnabled,
    ).toBe(true);
    expect(withUnsysCanvasGridAppState({ gridModeEnabled: true }).gridModeEnabled).toBe(true);
    expect(
      withUnsysCanvasGridAppState({}, { chrome: { gridModeEnabled: true } }).gridModeEnabled,
    ).toBe(true);
    const scene = readRepo("lib/work-canvas/work-canvas-scene.ts");
    expect(scene).toContain("chrome?.gridModeEnabled === \"boolean\" ? chrome.gridModeEnabled : false");
    expect(readRepo("components/ExcalidrawCanvas.tsx")).toContain("sidebarStyle.canvas.gridMode");
  });

  it("ships matching light and dark presets and takes theme from the style prop", () => {
    expect(UNSYS_CANVAS_DARK_STYLE.theme).toBe("dark");
    expect(UNSYS_CANVAS_LIGHT_STYLE.theme).toBe("light");
    expect(unsysCanvasStyleForTheme("light").canvas.background).toBe(
      UNSYS_CANVAS_LIGHT_BOARD_STYLE.background,
    );
    expect(unsysCanvasStyleForTheme("dark").tokens.background).toBe(
      DEFAULT_UNSYS_CANVAS_STYLE_TOKENS.background,
    );
    expect(unsysCanvasResolvedTheme({ theme: "light" })).toBe("light");
    expect(unsysCanvasResolvedTheme({ canvas: { background: "#f4f4f5" } as never })).toBe("light");
    expect(unsysCanvasResolvedTheme({ canvas: { background: "#18181b" } as never })).toBe("dark");
    const lightChrome = unsysCanvasBoardExcalidrawChrome(
      UNSYS_CANVAS_LIGHT_BOARD_STYLE,
      "light",
    );
    expect(lightChrome.viewBackgroundColor.toLowerCase()).toBe(
      UNSYS_CANVAS_LIGHT_BOARD_STYLE.background,
    );
    expect(lightChrome.currentItemStrokeColor.toLowerCase()).toBe(
      UNSYS_CANVAS_LIGHT_BOARD_STYLE.stroke,
    );
    const darkChrome = unsysCanvasBoardExcalidrawChrome(
      UNSYS_CANVAS_DARK_BOARD_STYLE,
      "dark",
    );
    expect(darkChrome.viewBackgroundColor).toBe(
      invertSessionCanvasColor(UNSYS_CANVAS_DARK_BOARD_STYLE.background),
    );
    const mount = readRepo("components/excalidraw-canvas/work-canvas-excalidraw-mount.tsx");
    expect(mount).toContain("theme={props.theme}");
    expect(mount).not.toContain('theme="dark"');
    expect(readRepo("UnsysCanvas.tsx")).toContain("unsysCanvasResolvedTheme");
    const chrome = readRepo("styles/chrome-theme.css");
    expect(chrome).toContain('[data-unsys-canvas-theme="light"]');
    expect(chrome).toContain("[data-unsys-canvas-minimap-toggle]");
    expect(chrome).toContain("[data-unsys-canvas-bookmark-button]");
    expect(readRepo("styles.css")).toContain("chrome-theme.css");
  });
});

describe("command chrome", () => {
  it("does not render a floating dockable command plate on the board", () => {
    const surface = readRepo("components/ExcalidrawCanvas.tsx");
    const bar = readRepo("components/excalidraw-canvas/canvas-prompt-bar.tsx");
    expect(surface + bar).not.toMatch(/command-dock/);
    expect(bar).not.toContain("CanvasPromptComposer");
    expect(bar).toContain("usePublishCanvasCommandApi");
    expect(bar).not.toMatch(/command-dock/);
    expect(readRepo("components/session-view/session-guide-panel.tsx")).toContain(
      "data-unsys-canvas-command=",
    );
    const sidebar = readRepo("styles/sidebar-theme.css");
    expect(sidebar).toContain("[data-unsys-canvas-command]:disabled");
    expect(sidebar).toContain("--unsys-canvas-sidebar-muted");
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
