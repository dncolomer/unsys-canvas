import { describe, expect, it } from "vitest";
import {
  acceptUnsysCanvasGhosts,
  applyUnsysCanvasAskReply,
  buildUnsysCanvasSpatialGraph,
  cleanUnsysCanvasDictation,
  compactUnsysCanvasContextElement,
  convertToExcalidrawElements,
  dismissUnsysCanvasGhosts,
  evaluateUnsysCanvasMath,
  extractUnsysCanvasCommandContext,
  formatUnsysCanvasSpatialContext,
  isUnsysCanvasGhostElement,
  isUnsysCanvasKnownCommandId,
  placeUnsysCanvasGhostFork,
  placeTurn,
  plotUnsysCanvasFn,
  promoteUnsysCanvasGhostsOnEdit,
  serializeUnsysCanvasScene,
  unsysCanvasIncomingOverlapsObstacles,
  unsysCanvasLatexParts,
  unsysCanvasSelectionSummary,
  unsysCanvasXaiNoteElements,
  type UnsysCanvasElement,
} from "@/lib/work-canvas/work-canvas";

function sceneOf(elements: UnsysCanvasElement[]) {
  return serializeUnsysCanvasScene({ elements, appState: {}, files: {} });
}

describe("spatial graph serializer", () => {
  it("emits Mermaid flowchart TD with USER vs AI, bound arrows, and 1-hop neighborhood", () => {
    const user = convertToExcalidrawElements([{ type: "text", text: "claim S=1", x: 0, y: 0 }]);
    const ai = unsysCanvasXaiNoteElements({
      text: "reply about S",
      x: 240,
      y: 0,
      customData: { author: "xai", unsysCanvasTurn: true },
    }).elements;
    const arrow = convertToExcalidrawElements([
      {
        type: "arrow",
        x: 40,
        y: 10,
        points: [
          [0, 0],
          [180, 0],
        ],
      },
    ]);
    arrow[0]!.startBinding = { elementId: user[0]!.id };
    arrow[0]!.endBinding = { elementId: ai.find((el) => el.type === "text")!.id };
    const circle = convertToExcalidrawElements([{ type: "ellipse", x: -8, y: -8, width: 48, height: 36 }]);
    const elements = [...user, ...ai, ...arrow, ...circle];
    const graph = buildUnsysCanvasSpatialGraph(elements, { selectedIds: [user[0]!.id], hop: 1 });
    expect(graph.mermaid).toContain("flowchart TD");
    expect(graph.mermaid).toContain("[USER]");
    expect(graph.mermaid).toContain("[AI]");
    expect(graph.mermaid).toMatch(/-->/);
    expect(graph.ink.some((item) => item.kind === "circle")).toBe(true);
    const summary = formatUnsysCanvasSpatialContext(elements, [user[0]!.id]);
    expect(summary).toContain("1-hop neighborhood");
    expect(unsysCanvasSelectionSummary(elements)).toContain("flowchart TD");
    const compact = compactUnsysCanvasContextElement(ai.find((el) => el.type === "text")!);
    expect(compact?.author).toBe("AI");
    const ctx = extractUnsysCanvasCommandContext({
      commandId: "ask",
      scene: sceneOf(elements),
      selectedElements: user,
    });
    expect(ctx.spatialGraph).toContain("flowchart TD");
  });

  it("keeps poke and fork as known model commands", () => {
    expect(isUnsysCanvasKnownCommandId("poke")).toBe(true);
    expect(isUnsysCanvasKnownCommandId("fork-ghosts")).toBe(true);
    expect(isUnsysCanvasKnownCommandId("lens-steelman")).toBe(true);
  });
});

describe("ghost lifecycle", () => {
  it("accepts, dismisses, and auto-promotes on edit or wiring", () => {
    const host = convertToExcalidrawElements([{ type: "text", text: "seed", x: 0, y: 0 }]);
    const forked = placeUnsysCanvasGhostFork(sceneOf(host), host);
    expect(forked.added.some(isUnsysCanvasGhostElement)).toBe(true);
    const ghost = forked.added.find(isUnsysCanvasGhostElement)!;
    const accepted = acceptUnsysCanvasGhosts(forked.scene, [ghost.id]);
    expect(accepted.changed).toBe(true);
    expect(accepted.scene.elements.some(isUnsysCanvasGhostElement)).toBe(false);

    const again = placeUnsysCanvasGhostFork(sceneOf(host), host);
    const gone = dismissUnsysCanvasGhosts(again.scene);
    expect(gone.scene.elements.some(isUnsysCanvasGhostElement)).toBe(false);

    const third = placeUnsysCanvasGhostFork(sceneOf(host), host);
    const moved = {
      ...third.scene,
      elements: third.scene.elements.map((el) =>
        el.id === third.added.find(isUnsysCanvasGhostElement)!.id ? { ...el, x: el.x + 40 } : el,
      ),
    };
    const promoted = promoteUnsysCanvasGhostsOnEdit(third.scene, moved);
    expect(promoted.changed).toBe(true);
    expect(
      promoted.scene.elements.find((el) => el.id === third.added.find(isUnsysCanvasGhostElement)!.id)
        ?.customData?.unsysCanvasGhost,
    ).toBeUndefined();
  });

  it("places poke replies as dashed ghost notes, not solid cards on the ink", () => {
    const host = convertToExcalidrawElements([{ type: "text", text: "Always true", x: 20, y: 20 }]);
    const next = applyUnsysCanvasAskReply({
      kind: "poke",
      live: sceneOf(host),
      selectedElements: host,
      payload: { text: "Counterexample: s=0\n\nCounterexample: empty set" },
    });
    const ghosts = next.elements.filter(isUnsysCanvasGhostElement);
    expect(ghosts.length).toBeGreaterThan(0);
    expect(ghosts.every((el) => el.strokeStyle === "dashed")).toBe(true);
  });
});

describe("KaTeX pairing", () => {
  it("treats $0$, $1$, $2$, $1/2$ as math so later spans stay intact", () => {
    const parts = unsysCanvasLatexParts("$0$ vs $1$ and $2$ then $1/2$");
    const math = parts.filter((part) => part.kind === "math").map((part) => part.value);
    expect(math).toEqual(["0", "1", "2", "1/2"]);
    const mixed = unsysCanvasLatexParts('"$1$, when $s=1$"');
    expect(mixed.filter((part) => part.kind === "math").map((part) => part.value)).toEqual(["1", "s=1"]);
  });
});

describe("placement group boxes", () => {
  it("treats a full note card as one obstacle so the next card does not land on it", () => {
    const first = unsysCanvasXaiNoteElements({ text: "card one with a long body of text", x: 0, y: 0 });
    const second = unsysCanvasXaiNoteElements({ text: "card two also tall", x: 8, y: 8 });
    expect(unsysCanvasIncomingOverlapsObstacles(second.elements, first.elements)).toBe(true);
    const placed = placeTurn(sceneOf(first.elements), { text: "card two also tall", origin: { x: 8, y: 8 } });
    const incoming = placed.elements.filter((el) => !first.elements.some((orig) => orig.id === el.id));
    expect(unsysCanvasIncomingOverlapsObstacles(incoming, first.elements)).toBe(false);
  });
});

describe("math pad", () => {
  it("evaluates sums and plots f(x) without eval", () => {
    const sum = evaluateUnsysCanvasMath("sum(1/n, n=1..10000)");
    expect(sum.ok).toBe(true);
    if (sum.ok) expect(sum.value).toBeGreaterThan(9);
    expect(evaluateUnsysCanvasMath("2^3+1")).toEqual({ ok: true, value: 9, expression: "2^3+1" });
    const plot = plotUnsysCanvasFn("sin(x)", { xmin: 0, xmax: Math.PI, samples: 20 });
    expect(plot.ok).toBe(true);
    if (plot.ok) expect(plot.points.length).toBeGreaterThan(5);
  });
});

describe("dictation cleanup", () => {
  it("drops fillers, stuttered duplicates, and repairs board terms", () => {
    const board = convertToExcalidrawElements([
      { type: "text", text: "Hamiltonian entropy", x: 0, y: 0 },
    ]);
    expect(cleanUnsysCanvasDictation("um the the hamiltonian entropy uh", board)).toMatch(/Hamiltonian entropy/i);
    expect(cleanUnsysCanvasDictation("you know like entropy entropy", board).toLowerCase()).not.toContain("you know");
  });
});
