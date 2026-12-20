/**
 * Local epistemic tension pins: unstated leaps, contradicting clusters,
 * and unsupported claims. Overlay only; never moves the thinker's ink.
 */
import {
  buildUnsysCanvasSpatialGraph,
  unsysCanvasElementText,
} from "@/lib/work-canvas/work-canvas-spatial-graph";
import { unsysCanvasMarkRect } from "@/lib/work-canvas/work-canvas-geometry";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export type UnsysCanvasTensionKind = "assumption" | "contradiction" | "leap";

export type UnsysCanvasTensionPin = {
  id: string;
  elementId: string;
  kind: UnsysCanvasTensionKind;
  probe: string;
  x: number;
  y: number;
};

const ASSUME = /\b(assume|assuming|obviously|clearly|just|must|always|never|everyone)\b/i;
const POS = /\b(always|must|is|true|holds)\b/i;
const NEG = /\b(never|cannot|can't|false|not|no)\b/i;

function overlapTokens(a: string, b: string): number {
  const ta = new Set(a.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2));
  let n = 0;
  for (const t of b.toLowerCase().split(/[^a-z0-9]+/)) {
    if (ta.has(t)) n += 1;
  }
  return n;
}

export function unsysCanvasTensionPins(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasTensionPin[] {
  const graph = buildUnsysCanvasSpatialGraph(elements, { hop: 1 });
  const live = (elements ?? []).filter((el) => el && !el.isDeleted);
  const byId = new Map(live.map((el) => [el.id, el]));
  const pins: UnsysCanvasTensionPin[] = [];
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();
  for (const edge of graph.edges) {
    if (edge.toId) incoming.set(edge.toId, (incoming.get(edge.toId) ?? 0) + (edge.bound ? 1 : 0));
    if (edge.fromId) outgoing.set(edge.fromId, (outgoing.get(edge.fromId) ?? 0) + 1);
    if (!edge.bound && (edge.fromId || edge.toId)) {
      const id = edge.toId || edge.fromId || edge.id;
      const el = byId.get(id);
      const rect = el ? unsysCanvasMarkRect(el) : null;
      if (el && rect) {
        pins.push({
          id: `leap-${edge.id}`,
          elementId: el.id,
          kind: "leap",
          probe: "This arrow is not bound. What is the missing step?",
          x: rect.maxX,
          y: rect.minY,
        });
      }
    }
  }
  for (const node of graph.nodes) {
    if (!node.text) continue;
    const el = byId.get(node.id);
    const rect = el ? unsysCanvasMarkRect(el) : null;
    if (!el || !rect) continue;
    const inCount = incoming.get(node.id) ?? 0;
    if (ASSUME.test(node.text) && inCount === 0) {
      pins.push({
        id: `assume-${node.id}`,
        elementId: node.id,
        kind: "assumption",
        probe: "Which assumption is doing the work here, and what if it fails?",
        x: rect.maxX,
        y: rect.minY,
      });
    }
    if (node.text.length > 24 && inCount === 0 && (outgoing.get(node.id) ?? 0) > 0 && POS.test(node.text)) {
      pins.push({
        id: `support-${node.id}`,
        elementId: node.id,
        kind: "leap",
        probe: "What evidence on this board supports this leap?",
        x: rect.maxX,
        y: rect.minY + 10,
      });
    }
  }
  for (let i = 0; i < graph.nodes.length; i += 1) {
    const a = graph.nodes[i]!;
    if (!a.text || !NEG.test(a.text) && !POS.test(a.text)) continue;
    for (let j = i + 1; j < graph.nodes.length; j += 1) {
      const b = graph.nodes[j]!;
      if (!b.text) continue;
      const oppose = (POS.test(a.text) && NEG.test(b.text)) || (NEG.test(a.text) && POS.test(b.text));
      if (!oppose || overlapTokens(a.text, b.text) < 2) continue;
      const el = byId.get(a.id);
      const rect = el ? unsysCanvasMarkRect(el) : null;
      if (!el || !rect) continue;
      pins.push({
        id: `contra-${a.id}-${b.id}`,
        elementId: a.id,
        kind: "contradiction",
        probe: `This cluster may fight "${unsysCanvasElementText(byId.get(b.id) ?? a).slice(0, 72)}". Which claim yields?`,
        x: rect.maxX,
        y: rect.minY,
      });
    }
  }
  const seen = new Set<string>();
  return pins.filter((pin) => {
    const key = `${pin.kind}:${pin.elementId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
