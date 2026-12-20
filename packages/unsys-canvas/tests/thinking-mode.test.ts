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
  parseUnsysCanvasProbeObservation,
  unsysCanvasLocalProbeObservation,
  unsysCanvasProbeShapeFromPrompt,
  resolveUnsysCanvasProbeShape,
  unsysCanvasFormatProbeObservationStamp,
  unsysCanvasProbeDiagramLayout,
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

  it("samples a curve on a named independent parameter, not only x", () => {
    const samples = unsysCanvasSampleProbeCurve("s^2", {}, { name: "s", min: 1, max: 3, steps: 8 });
    expect(samples[0]?.y).toBe(1);
    expect(samples[samples.length - 1]?.y).toBe(9);
  });

  it("translates a plot hunch into sliders", () => {
    const plot = unsysCanvasTranslateProbePrompt("plot 1/x");
    expect(plot?.kind).toBe("curve");
    expect(plot?.expression).toContain("1/x");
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

describe("probe deck observations", () => {
  it("does not invent math chrome for a humanities or biology hunch", () => {
    expect(unsysCanvasLocalProbeObservation("Did the plague change labor markets?", "auto")).toBe(
      null,
    );
    expect(
      unsysCanvasLocalProbeObservation("Does CRISPR off-target the guide RNA?", "auto"),
    ).toBe(null);
    expect(unsysCanvasProbeShapeFromPrompt("show me a table of two theories")).toBe("table");
    expect(unsysCanvasProbeShapeFromPrompt("plot this")).toBe("curve");
    expect(resolveUnsysCanvasProbeShape("auto", "map the mechanism")).toBe("diagram");
  });

  it("parses test, table, diagram, and curve JSON, plus text fallback", () => {
    const test = parseUnsysCanvasProbeObservation(
      JSON.stringify({
        kind: "test",
        title: "Labor shock",
        ifHolds: "Wages rise after the plague.",
        stress: "A region with no labor shortage.",
        check: "Compare day wages 1348 vs 1360.",
      }),
    );
    expect(test?.kind).toBe("test");
    if (test?.kind === "test") {
      expect(test.ifHolds).toMatch(/Wages/);
      expect(unsysCanvasFormatProbeObservationStamp(test)).toMatch(/Quick check/);
    }
    const table = parseUnsysCanvasProbeObservation(
      JSON.stringify({
        kind: "table",
        title: "Two theories",
        columns: ["Claim", "Evidence"],
        rows: [
          ["Malthus", "Wages track land"],
          ["Boserup", "Labor invents"],
        ],
      }),
    );
    expect(table?.kind).toBe("table");
    if (table?.kind === "table") {
      expect(table.columns).toEqual(["Claim", "Evidence"]);
      expect(table.rows).toHaveLength(2);
      expect(unsysCanvasFormatProbeObservationStamp(table)).toMatch(/Malthus/);
    }
    const diagram = parseUnsysCanvasProbeObservation(
      JSON.stringify({
        kind: "diagram",
        title: "Guide RNA",
        nodes: [
          { id: "g", label: "Guide" },
          { id: "c", label: "Cas9" },
          { id: "d", label: "Cut" },
        ],
        edges: [
          { from: "g", to: "c", label: "binds" },
          { from: "c", to: "d", label: "cleaves" },
        ],
      }),
    );
    expect(diagram?.kind).toBe("diagram");
    if (diagram?.kind === "diagram") {
      expect(diagram.nodes).toHaveLength(3);
      expect(unsysCanvasProbeDiagramLayout(diagram.nodes)).toHaveLength(3);
      expect(unsysCanvasFormatProbeObservationStamp(diagram)).toMatch(/binds/);
    }
    const mermaid = parseUnsysCanvasProbeObservation(
      "Guide[Guide] --> |binds| Cas9[Cas9]\nCas9 --> Cut[Cut]",
      "diagram",
    );
    expect(mermaid?.kind).toBe("diagram");
    const curve = parseUnsysCanvasProbeObservation(
      JSON.stringify({
        kind: "curve",
        title: "s squared",
        expression: "s^2",
        independent: "s",
        sliders: [{ name: "s", min: 0, max: 4, step: 0.5, value: 2 }],
      }),
    );
    expect(curve?.kind).toBe("curve");
    if (curve?.kind === "curve") {
      expect(curve.independent).toBe("s");
      expect(curve.sliders[0]?.name).toBe("s");
      expect(unsysCanvasFormatProbeObservationStamp(curve)).toMatch(/s\^2/);
    }
    const fallback = parseUnsysCanvasProbeObservation(
      "If enclosure holds, commons shrink.\nA parish that never enclosed.\nCount surviving commons.",
    );
    expect(fallback?.kind).toBe("test");
    const localPlot = unsysCanvasLocalProbeObservation("plot 1/x", "auto");
    expect(localPlot?.kind).toBe("curve");
  });

  it("keeps the Probe Deck bar generic until a curve observation arrives", () => {
    const bar = readRepo("components/thinking-mode/probe-deck-bar.tsx");
    expect(bar).toContain("UNSYS_CANVAS_PROBE_PLACEHOLDER");
    expect(bar).toContain("data-unsys-canvas-probe-submit");
    expect(bar).toContain("data-unsys-canvas-probe-shape");
    expect(bar).not.toMatch(/NUMERIC|FALSIFY|Falsify|Numeric/);
    expect(bar).toContain("data-unsys-canvas-probe-test");
    expect(bar).toContain("data-unsys-canvas-probe-table");
    expect(bar).toContain("data-unsys-canvas-probe-diagram");
    expect(bar).toContain("data-unsys-canvas-probe-curve-card");
    expect(readRepo("components/thinking-mode/use-thinking-harness.ts")).toContain("probe-observe");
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
      "probe-observe",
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
