import { describe, expect, it } from "vitest";
import { convertToExcalidrawElements } from "@/lib/work-canvas/work-canvas";
import {
  buildUnsysCanvasCommandPrompt,
  getUnsysCanvasCommand,
  isUnsysCanvasKnownCommandId,
} from "@/lib/work-canvas/command-registry";
import {
  clampUnsysCanvasThinkingMode,
  nextUnsysCanvasThinkingMode,
  readUnsysCanvasThinkingMode,
  resolveUnsysCanvasThinkingModes,
  unsysCanvasThinkingModeOverlays,
  unsysCanvasThinkingModeSwitcherVisible,
  writeUnsysCanvasThinkingMode,
  unsysCanvasFrontierAdvanceHot,
  unsysCanvasFrontierHotIds,
  unsysCanvasCompressFrontierPrior,
  unsysCanvasApplyFrontierWakeView,
  unsysCanvasRestoreFrontierWakeView,
  parseUnsysCanvasFrontierVectors,
  unsysCanvasEvalProbeExpression,
  unsysCanvasTranslateProbePrompt,
  parseUnsysCanvasProbeSpec,
  unsysCanvasSampleProbeCurve,
  parseUnsysCanvasSurpriseSignals,
  UNSYS_CANVAS_DEFAULT_THINKING_MODE,
} from "@/lib/thinking-mode";
import { readRepo } from "./helpers/surface-source";

function textEl(id: string, text: string, updated: number) {
  const el = convertToExcalidrawElements([{ type: "text", text, x: 10, y: 10 }])[0]!;
  el.id = id;
  el.updated = updated;
  el.version = updated;
  el.originalText = text;
  return el;
}

describe("thinking mode state", () => {
  it("defaults to Open World and clamps to available modes", () => {
    expect(UNSYS_CANVAS_DEFAULT_THINKING_MODE).toBe("open-world");
    expect(resolveUnsysCanvasThinkingModes(["frontier", "open-world"])).toEqual([
      "frontier",
      "open-world",
    ]);
    expect(clampUnsysCanvasThinkingMode("probe-deck", ["open-world", "frontier"])).toBe(
      "open-world",
    );
    expect(nextUnsysCanvasThinkingMode("open-world", ["open-world", "frontier", "probe-deck"])).toBe(
      "frontier",
    );
  });

  it("hides every switcher and non-open-world overlay when a host forces Open World", () => {
    const host = {
      thinkingMode: "open-world" as const,
      availableThinkingModes: ["open-world"] as const,
      showThinkingModeSwitcher: false,
    };
    const available = resolveUnsysCanvasThinkingModes(host.availableThinkingModes);
    expect(available).toEqual(["open-world"]);
    expect(unsysCanvasThinkingModeSwitcherVisible(host)).toBe(false);
    expect(unsysCanvasThinkingModeSwitcherVisible({ availableThinkingModes: ["open-world"] })).toBe(
      false,
    );
    expect(
      unsysCanvasThinkingModeSwitcherVisible({
        showThinkingModeSwitcher: false,
        availableThinkingModes: ["open-world", "frontier", "probe-deck", "surprise-margin"],
      }),
    ).toBe(false);
    expect(
      unsysCanvasThinkingModeSwitcherVisible({
        availableThinkingModes: ["open-world", "frontier"],
      }),
    ).toBe(true);
    const mode = clampUnsysCanvasThinkingMode("frontier", available);
    expect(mode).toBe("open-world");
    expect(unsysCanvasThinkingModeOverlays(mode)).toEqual({
      frontier: false,
      probeDeck: false,
      surpriseMargin: false,
    });
    const surface = readRepo("components/ExcalidrawCanvas.tsx");
    expect(surface).toContain("thinking.showSwitcher");
    expect(surface).toContain("thinking.cycle()");
    expect(surface).toContain("thinking.overlays.frontier");
    expect(surface).toContain("thinking.overlays.probeDeck");
    expect(surface).toContain("thinking.overlays.surpriseMargin");
    expect(surface).not.toContain("thinking.hideLaser ? null");
    expect(surface).not.toContain("thinking.showBadge");
    const picker = readRepo("components/thinking-mode/thinking-mode-picker.tsx");
    expect(picker).toContain("if (!visible) return null");
    expect(picker).toContain("unsysCanvasThinkingModeSwitcherVisible");
  });

  it("reads and writes storage", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    expect(readUnsysCanvasThinkingMode(storage)).toBe("open-world");
    writeUnsysCanvasThinkingMode("surprise-margin", storage);
    expect(readUnsysCanvasThinkingMode(storage)).toBe("surprise-margin");
    expect(
      readUnsysCanvasThinkingMode(storage, "unsys-canvas.thinkingMode", ["open-world", "frontier"]),
    ).toBe("open-world");
  });
});

describe("frontier wake and prior", () => {
  it("tracks the hottest marks and compresses the wake", () => {
    const a = textEl("a", "old claim", 1);
    const b = textEl("b", "hot step", 4);
    const c = textEl("c", "also hot", 3);
    const d = textEl("d", "wake note", 2);
    const hot = unsysCanvasFrontierHotIds([a, b, c, d], 2);
    expect(hot).toContain("b");
    expect(hot).toContain("c");
    expect(hot).not.toContain("a");
    const prior = unsysCanvasCompressFrontierPrior([a, b, c, d], hot);
    expect(prior.frontier).toMatch(/hot step/);
    expect(prior.prior).toMatch(/older marks/);
    expect(prior.prior).toMatch(/old claim|wake note/);
  });

  it("advances the hot set from a scene edit", () => {
    const a = textEl("a", "keep", 1);
    const b = textEl("b", "hot", 2);
    const nextB = textEl("b", "hot", 2);
    const c = textEl("c", "new stroke", 9);
    const hot = unsysCanvasFrontierAdvanceHot([a, b], [a, nextB, c], ["b"]);
    expect(hot[0]).toBe("c");
    expect(hot).toContain("b");
  });

  it("dims the wake without destroying original opacity for restore", () => {
    const a = textEl("a", "wake", 1);
    a.opacity = 100;
    const b = textEl("b", "hot", 2);
    b.opacity = 100;
    const dimmed = unsysCanvasApplyFrontierWakeView([a, b], new Set(["b"]), 28);
    expect(dimmed.find((el) => el.id === "a")?.opacity).toBe(28);
    expect(dimmed.find((el) => el.id === "b")?.opacity).toBe(100);
    const restored = unsysCanvasRestoreFrontierWakeView(dimmed, new Map([["a", 100], ["b", 100]]));
    expect(restored.find((el) => el.id === "a")?.opacity).toBe(100);
  });

  it("parses 1-2 surprise vectors from JSON", () => {
    const parsed = parseUnsysCanvasFrontierVectors(
      JSON.stringify({
        vectors: [
          { text: "If n=0 the sum collapses.", kind: "limit" },
          { text: "The next term is 1/4.", kind: "consequence" },
          { text: "ignored third" },
        ],
      }),
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.kind).toBe("limit");
    expect(parsed[1]?.text).toMatch(/1\/4/);
  });
});

describe("probe deck evaluator", () => {
  it("evaluates expressions without eval", () => {
    expect(unsysCanvasEvalProbeExpression("1+2*3")).toEqual({ ok: true, value: 7 });
    expect(unsysCanvasEvalProbeExpression("2^3")).toEqual({ ok: true, value: 8 });
    expect(unsysCanvasEvalProbeExpression("sin(0)")).toEqual({ ok: true, value: 0 });
    const harmonic = unsysCanvasEvalProbeExpression("sum(1/k,k,1,n)", { n: 4 });
    expect(harmonic.ok).toBe(true);
    if (harmonic.ok) expect(harmonic.value).toBeCloseTo(1 + 1 / 2 + 1 / 3 + 1 / 4);
    expect(unsysCanvasEvalProbeExpression("process.exit(1)").ok).toBe(false);
    expect(unsysCanvasEvalProbeExpression("eval(1)").ok).toBe(false);
  });

  it("translates a numeric or plot hunch into sliders", () => {
    const harmonic = unsysCanvasTranslateProbePrompt("harmonic series partial sum up to N");
    expect(harmonic?.expression).toBe("sum(1/k,k,1,n)");
    expect(harmonic?.sliders.some((item) => item.name === "n")).toBe(true);
    const plot = unsysCanvasTranslateProbePrompt("plot 1/x");
    expect(plot?.kind).toBe("curve");
    expect(plot?.expression).toContain("1/x");
    const samples = unsysCanvasSampleProbeCurve("1/x", {}, { min: 1, max: 4, steps: 3 });
    expect(samples.some((item) => item.y != null)).toBe(true);
  });

  it("parses a model probe-translate payload", () => {
    const spec = parseUnsysCanvasProbeSpec(
      JSON.stringify({
        kind: "curve",
        label: "1/x",
        expression: "1/x",
        sliders: [{ name: "x", min: -4, max: 4, step: 0.5, value: 1 }],
      }),
    );
    expect(spec?.expression).toBe("1/x");
    expect(spec?.sliders[0]?.name).toBe("x");
  });
});

describe("surprise margin parsing", () => {
  it("keeps at most three single-line signals", () => {
    const signals = parseUnsysCanvasSurpriseSignals(
      JSON.stringify({
        implication: "The partial sum grows without bound.",
        uncertainty: "How fast after n=10?",
        observation: "H_10 is about 2.93",
      }),
    );
    expect(signals).toHaveLength(3);
    expect(signals.map((item) => item.kind)).toEqual([
      "implication",
      "uncertainty",
      "observation",
    ]);
    expect(signals[0]?.text).not.toMatch(/\n/);
  });
});

describe("thinking mode registry and chrome", () => {
  it("registers hidden model commands and keeps them out of the catalog", () => {
    for (const id of [
      "frontier-project",
      "probe-translate",
      "probe-consequence",
      "surprise-margin",
    ] as const) {
      expect(isUnsysCanvasKnownCommandId(id)).toBe(true);
      expect(getUnsysCanvasCommand(id)?.catalog).toBe(false);
      const prompt = buildUnsysCanvasCommandPrompt(id, {
        selectedElements: [{ id: "t1", type: "text", x: 0, y: 0, text: "H = sum 1/n" }],
        prompt: "older marks. a prior.",
      });
      expect(prompt.messages[0]?.role).toBe("system");
      expect(prompt.messages[1]?.content.length).toBeGreaterThan(20);
      expect(prompt.responseFormat).toBe("json");
    }
  });

  it("wires Settings picker, badge, and mode chrome without banned copy", () => {
    const surface = readRepo("components/ExcalidrawCanvas.tsx");
    expect(surface).toContain("data-unsys-canvas-thinking-mode");
    expect(surface).toContain("ProbeDeckBar");
    expect(surface).toContain("SurpriseMarginStrip");
    expect(surface).toContain("FrontierVectorLayer");
    expect(surface).not.toMatch(/openlesson|skill|scoring|profiling|landed|full privacy|anonymous/i);
    const picker = readRepo("components/thinking-mode/thinking-mode-picker.tsx");
    expect(picker).toContain("Thinking mode");
    expect(picker).not.toMatch(/—/);
    expect(readRepo("UnsysCanvas.tsx")).toContain("ExcalidrawCanvas");
    expect(readRepo("index.ts")).toContain("UnsysCanvasThinkingModePicker");
    expect(readRepo("index.ts")).toContain("UNSYS_CANVAS_THINKING_MODE_IDS");
    expect(readRepo("index.ts")).toContain("unsysCanvasThinkingModeSwitcherVisible");
    expect(readRepo("components/thinking-mode/use-thinking-harness.ts")).toContain("async function runAsk");
    expect(readRepo("components/excalidraw-canvas/laser-toolbar-slot.tsx")).toContain(
      "placeUnsysLaserToolbarSlot",
    );
  });
});
