import { describe, expect, it } from "vitest";
import {
  DEFAULT_UNSYS_CANVAS_LAYOUT,
  parseUnsysCanvasLayout,
  withUnsysCanvasLayoutQuery,
} from "@/lib/unsys-canvas-layout";

describe("board menu layout flag", () => {
  it("reads ?layout=a|b|c|d and falls back to the default", () => {
    expect(parseUnsysCanvasLayout("?layout=b")).toBe("b");
    expect(parseUnsysCanvasLayout("?x=1&layout=D")).toBe("d");
    expect(parseUnsysCanvasLayout("?layout=z")).toBe(DEFAULT_UNSYS_CANVAS_LAYOUT);
    expect(parseUnsysCanvasLayout("")).toBe(DEFAULT_UNSYS_CANVAS_LAYOUT);
    expect(parseUnsysCanvasLayout(null)).toBe(DEFAULT_UNSYS_CANVAS_LAYOUT);
  });

  it("keeps an explicit layout when linking to another board", () => {
    expect(withUnsysCanvasLayoutQuery("/board/#tc1.abc", "?layout=c")).toBe(
      "/board/?layout=c#tc1.abc",
    );
    expect(withUnsysCanvasLayoutQuery("/board/#tc1.abc", "")).toBe("/board/#tc1.abc");
    expect(withUnsysCanvasLayoutQuery("/board/?layout=a#h", "?layout=c")).toBe("/board/?layout=a#h");
  });
});

import {
  unsysCanvasLayoutAutosaves,
  unsysCanvasLayoutFocusMode,
  unsysCanvasLayoutHasSwitcher,
} from "@/lib/unsys-canvas-layout";

describe("layout feature flags", () => {
  it("accepts layout e and gives it autosave, the switcher and focus mode", () => {
    expect(parseUnsysCanvasLayout("?layout=e")).toBe("e");
    expect(unsysCanvasLayoutAutosaves("e")).toBe(true);
    expect(unsysCanvasLayoutAutosaves("d")).toBe(true);
    expect(unsysCanvasLayoutAutosaves("a")).toBe(false);
    expect(unsysCanvasLayoutHasSwitcher("e")).toBe(true);
    expect(unsysCanvasLayoutHasSwitcher("d")).toBe(false);
    expect(unsysCanvasLayoutFocusMode("e", "")).toBe(true);
    expect(unsysCanvasLayoutFocusMode("a", "")).toBe(false);
  });

  it("lets ?focus= override focus mode in any layout", () => {
    expect(unsysCanvasLayoutFocusMode("a", "?focus=on")).toBe(true);
    expect(unsysCanvasLayoutFocusMode("e", "?layout=e&focus=off")).toBe(false);
  });
});
