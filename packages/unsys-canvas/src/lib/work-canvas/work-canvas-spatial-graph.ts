/**
 * Structured spatial graph for LLM context: Mermaid topology, ink attribution,
 * and a 1-hop neighborhood around the active region.
 */
import {
  unsysCanvasMarkRect,
  unsysCanvasPositiveAreaOverlap,
  unsysCanvasUnionRect,
  type UnsysCanvasRect,
} from "@/lib/work-canvas/work-canvas-geometry";
import type { UnsysCanvasContextElement } from "@/lib/work-canvas/command-registry";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";
import { BOARD_INSTRUCTION_NOTE_KEY } from "@/lib/work-canvas/work-canvas-scene";

export type UnsysCanvasActorKind = "USER" | "AI";

export type UnsysCanvasInkKind =
  | "circle"
  | "underline"
  | "bracket"
  | "question"
  | "check"
  | "box"
  | "scribble";

export type UnsysCanvasInkAttribution = {
  inkId: string;
  kind: UnsysCanvasInkKind;
  targetIds: string[];
  note: string;
};

export type UnsysCanvasSpatialNode = {
  id: string;
  mermaidId: string;
  actor: UnsysCanvasActorKind;
  type: string;
  text: string;
  x: number;
  y: number;
  strokeColor: string;
  groupId: string | null;
  frameId: string | null;
  ghost: boolean;
};

export type UnsysCanvasSpatialEdge = {
  id: string;
  fromId: string | null;
  toId: string | null;
  bound: boolean;
  directed: boolean;
  strokeColor: string;
  ghost: boolean;
};

export type UnsysCanvasSpatialGraph = {
  nodes: UnsysCanvasSpatialNode[];
  edges: UnsysCanvasSpatialEdge[];
  frames: { id: string; label: string; memberIds: string[] }[];
  ink: UnsysCanvasInkAttribution[];
  mermaid: string;
  inkSummary: string;
  neighborhood: string;
};

const CHROME_PARTS = new Set(["header", "label", "body"]);

export function unsysCanvasElementActor(el: UnsysCanvasElement | UnsysCanvasContextElement): UnsysCanvasActorKind {
  const rec = el as Record<string, unknown>;
  const data = (rec.customData && typeof rec.customData === "object"
    ? (rec.customData as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const author = String(data.author || rec.author || "").toLowerCase();
  if (author === "xai" || author === "ai" || data.unsysCanvasTurn === true || data.unsysCanvasGhost === true) {
    return "AI";
  }
  return "USER";
}

export function unsysCanvasElementText(
  el: Pick<UnsysCanvasElement, "originalText" | "text"> | UnsysCanvasContextElement,
): string {
  return String(("originalText" in el ? el.originalText : "") || el.text || "")
    .replace(/\s+/g, " ")
    .trim();
}

function skipChrome(el: UnsysCanvasElement): boolean {
  const part = el.customData?.[BOARD_INSTRUCTION_NOTE_KEY];
  return part === "header" || part === "label" || part === "body" || CHROME_PARTS.has(String(part || ""));
}

function bindingId(el: UnsysCanvasElement, key: "startBinding" | "endBinding"): string {
  const rec = el as Record<string, unknown>;
  const value = rec[key];
  const id = value && typeof value === "object" ? (value as { elementId?: unknown }).elementId : null;
  return typeof id === "string" ? id.trim() : "";
}

function mermaidSafeId(id: string, used: Set<string>): string {
  const base = `n${id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 18) || "x"}`;
  let next = base;
  let i = 2;
  while (used.has(next)) {
    next = `${base}${i}`;
    i += 1;
  }
  used.add(next);
  return next;
}

function mermaidLabel(node: UnsysCanvasSpatialNode): string {
  const raw = node.text || node.type;
  const clipped = raw.replace(/"/g, "'").replace(/[\[\]]/g, "").slice(0, 80);
  const ghost = node.ghost ? " ghost" : "";
  return `${node.mermaidId}["[${node.actor}${ghost}] ${clipped}"]`;
}

function strokeNote(color: string): string {
  const c = color.trim();
  if (!c || c === "transparent") return "";
  return ` %% stroke=${c}`;
}

function overlapScore(a: UnsysCanvasRect, b: UnsysCanvasRect): number {
  const w = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const h = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  if (w <= 0 || h <= 0) return 0;
  const area = w * h;
  const aArea = Math.max(1, (a.maxX - a.minX) * (a.maxY - a.minY));
  return area / aArea;
}

function classifyInk(el: UnsysCanvasElement): UnsysCanvasInkKind | null {
  const text = unsysCanvasElementText(el);
  if (el.type === "text") {
    const t = text.replace(/\s+/g, "");
    if (t === "?" || t.endsWith("?")) return "question";
    if (/^\[.*\]$/.test(t) || t === "[" || t === "]" || t === "[...]") return "bracket";
    if (t === "✓" || t === "✔" || /^v$/i.test(t)) return "check";
    return null;
  }
  if (el.type === "ellipse") return "circle";
  if (el.type === "rectangle" || el.type === "diamond") {
    const hasText = Boolean(text);
    if (!hasText) return "box";
    return null;
  }
  if (el.type !== "freedraw" && el.type !== "line") return null;
  const rect = unsysCanvasMarkRect(el);
  if (!rect) return "scribble";
  const w = rect.maxX - rect.minX;
  const h = rect.maxY - rect.minY;
  const points = Array.isArray(el.points) ? el.points : [];
  const first = points[0];
  const last = points[points.length - 1];
  const closed =
    first &&
    last &&
    Math.hypot(Number(first[0]) - Number(last[0]), Number(first[1]) - Number(last[1])) < Math.max(12, Math.min(w, h) * 0.25);
  if (closed && Math.abs(w - h) < Math.max(w, h) * 0.45) return "circle";
  if (w > h * 2.2 && h < 28) return "underline";
  if (points.length >= 3 && w < 48 && h < 48) return "check";
  if (w < 18 && h > 28) return "bracket";
  return "scribble";
}

function targetsForInk(
  ink: UnsysCanvasElement,
  candidates: readonly UnsysCanvasElement[],
): string[] {
  const inkRect = unsysCanvasMarkRect(ink);
  if (!inkRect) return [];
  const pad = {
    minX: inkRect.minX - 16,
    minY: inkRect.minY - 16,
    maxX: inkRect.maxX + 16,
    maxY: inkRect.maxY + 16,
  };
  const hits: { id: string; score: number }[] = [];
  for (const el of candidates) {
    if (el.id === ink.id || el.isDeleted) continue;
    const text = unsysCanvasElementText(el);
    if (!text && el.type !== "text") continue;
    const rect = unsysCanvasMarkRect(el);
    if (!rect) continue;
    if (!unsysCanvasPositiveAreaOverlap(pad, rect) && overlapScore(inkRect, rect) <= 0) continue;
    hits.push({ id: el.id, score: overlapScore(inkRect, rect) + (text ? 0.2 : 0) });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, 3).map((hit) => hit.id);
}

export function unsysCanvasLiveContentElements(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): UnsysCanvasElement[] {
  return (elements ?? []).filter((el) => el && !el.isDeleted && el.type !== "cursor" && !skipChrome(el));
}

export function buildUnsysCanvasSpatialGraph(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  options?: { selectedIds?: readonly string[] | null; hop?: number },
): UnsysCanvasSpatialGraph {
  const live = unsysCanvasLiveContentElements(elements);
  const selected = new Set((options?.selectedIds ?? []).filter(Boolean));
  const usedIds = new Set<string>();
  const nodes: UnsysCanvasSpatialNode[] = [];
  const nodeById = new Map<string, UnsysCanvasSpatialNode>();
  const frames: UnsysCanvasSpatialGraph["frames"] = [];

  for (const el of live) {
    if (el.type === "arrow" || el.type === "line" || el.type === "freedraw") continue;
    if (el.type === "frame") {
      const memberIds = live
        .filter((other) => other.frameId === el.id || (other.groupIds ?? []).includes(el.id))
        .map((other) => other.id);
      frames.push({
        id: el.id,
        label: unsysCanvasElementText(el) || "frame",
        memberIds,
      });
      continue;
    }
    const text = unsysCanvasElementText(el);
    if (!text && el.type !== "text" && el.type !== "rectangle" && el.type !== "ellipse" && el.type !== "diamond") {
      continue;
    }
    const node: UnsysCanvasSpatialNode = {
      id: el.id,
      mermaidId: mermaidSafeId(el.id, usedIds),
      actor: unsysCanvasElementActor(el),
      type: el.type,
      text,
      x: Number(el.x) || 0,
      y: Number(el.y) || 0,
      strokeColor: String(el.strokeColor || ""),
      groupId: Array.isArray(el.groupIds) ? String(el.groupIds[0] || "") || null : null,
      frameId: el.frameId ? String(el.frameId) : null,
      ghost: Boolean(el.customData?.unsysCanvasGhost),
    };
    nodes.push(node);
    nodeById.set(el.id, node);
  }

  const edges: UnsysCanvasSpatialEdge[] = [];
  for (const el of live) {
    if (el.type !== "arrow" && el.type !== "line") continue;
    const startId = bindingId(el, "startBinding");
    const endId = bindingId(el, "endBinding");
    edges.push({
      id: el.id,
      fromId: startId || null,
      toId: endId || null,
      bound: Boolean(startId || endId),
      directed: el.type === "arrow",
      strokeColor: String(el.strokeColor || ""),
      ghost: Boolean(el.customData?.unsysCanvasGhost) || String(el.strokeStyle || "") === "dashed",
    });
  }

  const inkEls = live.filter((el) => classifyInk(el));
  const inkTargets = live.filter((el) => nodeById.has(el.id) || unsysCanvasElementText(el));
  const ink: UnsysCanvasInkAttribution[] = [];
  for (const el of inkEls) {
    const kind = classifyInk(el);
    if (!kind) continue;
    if (nodeById.has(el.id) && (kind === "box" ? unsysCanvasElementText(el) : false)) continue;
    const targetIds = targetsForInk(el, inkTargets).filter((id) => id !== el.id);
    if (!targetIds.length && kind === "scribble") continue;
    ink.push({
      inkId: el.id,
      kind,
      targetIds,
      note: `${kind} on ${targetIds.join(", ") || "empty space"}`,
    });
  }

  const selectedNodeIds = selected.size
    ? nodes.filter((node) => selected.has(node.id)).map((node) => node.id)
    : nodes.map((node) => node.id);
  const hop = options?.hop === 0 ? 0 : 1;
  const neighborhoodIds = new Set(selectedNodeIds);
  if (hop > 0) {
    for (const edge of edges) {
      if (edge.fromId && neighborhoodIds.has(edge.fromId) && edge.toId) neighborhoodIds.add(edge.toId);
      if (edge.toId && neighborhoodIds.has(edge.toId) && edge.fromId) neighborhoodIds.add(edge.fromId);
    }
  }

  const mermaidNodes = (selected.size ? nodes.filter((node) => neighborhoodIds.has(node.id)) : nodes).slice(0, 80);
  const mermaidIdOf = new Map(mermaidNodes.map((node) => [node.id, node.mermaidId]));
  const lines = ["flowchart TD"];
  for (const node of mermaidNodes) {
    lines.push(`  ${mermaidLabel(node)}${strokeNote(node.strokeColor)}`);
  }
  for (const frame of frames) {
    const members = frame.memberIds.filter((id) => mermaidIdOf.has(id));
    if (!members.length) continue;
    const fid = mermaidSafeId(frame.id, usedIds);
    lines.push(`  subgraph ${fid}["${frame.label.replace(/"/g, "'").slice(0, 40)}"]`);
    for (const id of members) lines.push(`    ${mermaidIdOf.get(id)}`);
    lines.push("  end");
  }
  let unbound = 0;
  for (const edge of edges) {
    const from = edge.fromId ? mermaidIdOf.get(edge.fromId) : null;
    const to = edge.toId ? mermaidIdOf.get(edge.toId) : null;
    if (!from && !to) continue;
    const arrow = edge.directed ? (edge.bound ? "-->" : "-.->") : (edge.bound ? "---" : "-.-");
    if (from && to) {
      lines.push(`  ${from} ${arrow} ${to}${strokeNote(edge.strokeColor)}`);
      continue;
    }
    unbound += 1;
    const loose = mermaidSafeId(`u${unbound}`, usedIds);
    lines.push(`  ${loose}(("unbound"))`);
    if (from) lines.push(`  ${from} ${arrow} ${loose}${strokeNote(edge.strokeColor)}`);
    else if (to) lines.push(`  ${loose} ${arrow} ${to}${strokeNote(edge.strokeColor)}`);
  }
  const mermaid = lines.join("\n");

  const inkSummary = ink.length
    ? ink
        .map((item) => {
          const names = item.targetIds
            .map((id) => nodeById.get(id)?.text || id)
            .filter(Boolean)
            .join("; ");
          return `- ${item.kind} -> ${names || "(no text)"}`;
        })
        .join("\n")
    : "(none)";

  const neighborhood = mermaidNodes
    .map((node) => `${node.mermaidId} [${node.actor}] ${node.text || node.type}`)
    .join("\n");

  return { nodes, edges, frames, ink, mermaid, inkSummary, neighborhood };
}

export function formatUnsysCanvasSpatialContext(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  selectedIds?: readonly string[] | null,
): string {
  const graph = buildUnsysCanvasSpatialGraph(elements, { selectedIds, hop: 1 });
  const live = unsysCanvasLiveContentElements(elements);
  if (!live.length) return "(none)";
  return [
    "Spatial graph (Mermaid flowchart TD). [USER] is the thinker's ink. [AI] is a model note. Bound arrows use --> ; unbound arrows use -.-> .",
    graph.mermaid,
    "",
    "Ink and marks on text/formulas:",
    graph.inkSummary,
    "",
    "1-hop neighborhood:",
    graph.neighborhood || "(none)",
  ].join("\n");
}

export function compactUnsysCanvasSpatialFields(
  el: Partial<UnsysCanvasElement> | UnsysCanvasContextElement,
): Pick<
  UnsysCanvasContextElement,
  "author" | "strokeColor" | "strokeStyle" | "groupId" | "frameId" | "ghost" | "bound"
> {
  const rec = el as Record<string, unknown>;
  const actor = unsysCanvasElementActor(el as UnsysCanvasElement);
  const data = rec.customData && typeof rec.customData === "object" ? (rec.customData as Record<string, unknown>) : {};
  const groupId = Array.isArray(rec.groupIds) ? String(rec.groupIds[0] || "").trim() : "";
  const frameId = typeof rec.frameId === "string" ? rec.frameId.trim() : "";
  const strokeColor = typeof rec.strokeColor === "string" ? rec.strokeColor : "";
  const strokeStyle = typeof rec.strokeStyle === "string" ? rec.strokeStyle : "";
  const startId = typeof rec.startId === "string" ? rec.startId : "";
  const endId = typeof rec.endId === "string" ? rec.endId : "";
  const bound = Boolean(startId || endId);
  return {
    author: actor,
    ...(strokeColor ? { strokeColor } : {}),
    ...(strokeStyle ? { strokeStyle } : {}),
    ...(groupId ? { groupId } : {}),
    ...(frameId ? { frameId } : {}),
    ...(data.unsysCanvasGhost ? { ghost: true } : {}),
    ...(bound ? { bound: true } : {}),
  };
}

export function unsysCanvasElementsInRect(
  elements: readonly UnsysCanvasElement[],
  rect: UnsysCanvasRect,
): UnsysCanvasElement[] {
  return elements.filter((el) => {
    if (el.isDeleted) return false;
    const box = unsysCanvasMarkRect(el);
    if (!box) return false;
    return unsysCanvasPositiveAreaOverlap(box, rect);
  });
}

export function unsysCanvasScopeBounds(
  elements: readonly UnsysCanvasElement[],
): UnsysCanvasRect | null {
  return unsysCanvasUnionRect(elements.map((el) => unsysCanvasMarkRect(el)));
}
