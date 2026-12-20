import { describe, expect, it } from "vitest";
import {
  extractUnsysCanvasMathExpression,
  filterUnsysCanvasSlashEntries,
  looksLikeUnsysCanvasMathSource,
  parseUnsysCanvasSlashInput,
  resolveUnsysCanvasMathPrompt,
  resolveUnsysCanvasSpatialFeatures,
  unsysCanvasCommandDraft,
  unsysCanvasCommandNeedsSelection,
  unsysCanvasSlashCatalog,
} from "@/lib/work-canvas/work-canvas";

describe("spatial feature toggles", () => {
  it("defaults every tool on and lets the host lock one off", () => {
    const all = resolveUnsysCanvasSpatialFeatures();
    expect(all.math).toBe(true);
    expect(all.poke).toBe(true);
    const locked = resolveUnsysCanvasSpatialFeatures({ radar: false, math: true }, { radar: true, poke: false });
    expect(locked.radar).toBe(false);
    expect(locked.poke).toBe(false);
    expect(locked.math).toBe(true);
  });
});

describe("slash autocomplete", () => {
  it("lists spatial and built-in commands and filters as the thinker types", () => {
    const catalog = unsysCanvasSlashCatalog();
    expect(filterUnsysCanvasSlashEntries("st", catalog).some((row) => row.id === "poke")).toBe(true);
    expect(filterUnsysCanvasSlashEntries("for", catalog).some((row) => row.id === "fork-ghosts")).toBe(true);
    expect(filterUnsysCanvasSlashEntries("ma", catalog).map((row) => row.id)).toEqual(["math"]);
    expect(filterUnsysCanvasSlashEntries("ma", catalog).some((row) => row.id === "math")).toBe(true);
    expect(filterUnsysCanvasSlashEntries("reg", catalog).some((row) => row.id === "region")).toBe(true);
    expect(filterUnsysCanvasSlashEntries("sim", catalog).some((row) => row.id === "simplify")).toBe(true);
    expect(filterUnsysCanvasSlashEntries("cry", catalog).some((row) => row.id === "crystallize")).toBe(true);
    expect(parseUnsysCanvasSlashInput("/steelman").exactId).toBe("lens-steelman");
    expect(parseUnsysCanvasSlashInput("/stress-test focus on s=1").rest).toBe("focus on s=1");
    expect(parseUnsysCanvasSlashInput("/math sum of 1/n up to 10000")).toEqual(
      expect.objectContaining({ exactId: "math", rest: "sum of 1/n up to 10000" }),
    );
    expect(unsysCanvasCommandDraft("/simplify").exactId).toBe("simplify");
    expect(unsysCanvasCommandDraft("/latest").exactId).toBe("focus-latest");
    expect(unsysCanvasCommandNeedsSelection("math")).toBe(false);
    expect(unsysCanvasCommandNeedsSelection("poke")).toBe(true);
  });

  it("hides tools the host or thinker turned off", () => {
    const catalog = unsysCanvasSlashCatalog({ features: { math: false, poke: false } });
    expect(catalog.some((row) => row.id === "math")).toBe(false);
    expect(catalog.some((row) => row.id === "poke")).toBe(false);
    expect(catalog.some((row) => row.id === "simplify")).toBe(true);
  });
});

describe("math prompt translation", () => {
  it("treats evaluator syntax as ready and parses a model JSON reply", () => {
    expect(looksLikeUnsysCanvasMathSource("sum(1/n, n=1..10000)")).toBe(true);
    expect(looksLikeUnsysCanvasMathSource("1+1")).toBe(true);
    expect(looksLikeUnsysCanvasMathSource("sum of 1/n up to 10000")).toBe(false);
    expect(extractUnsysCanvasMathExpression('{"expression":"sum(1/n, n=1..10000)"}')).toBe(
      "sum(1/n, n=1..10000)",
    );
    expect(extractUnsysCanvasMathExpression("```json\n{\"expression\":\"ln(x)\"}\n```")).toBe("ln(x)");
  });

  it("skips the model when the input is already runnable", async () => {
    const resolved = await resolveUnsysCanvasMathPrompt({
      text: "sum(1/n, n=1..10)",
      runModel: async () => {
        throw new Error("should not call the model");
      },
    });
    expect(resolved.viaModel).toBe(false);
    expect(resolved.expression).toBe("sum(1/n, n=1..10)");
  });

  it("asks the model for plain language and keeps the clean expression", async () => {
    const resolved = await resolveUnsysCanvasMathPrompt({
      text: "sum of 1/n up to 10000",
      runModel: async (request) => {
        expect(request.commandId).toBe("math-translate");
        expect(request.messages.some((row) => row.content.includes("sum of 1/n"))).toBe(true);
        return { text: '{"expression":"sum(1/n, n=1..10000)"}' };
      },
    });
    expect(resolved.viaModel).toBe(true);
    expect(resolved.expression).toBe("sum(1/n, n=1..10000)");
  });
});
