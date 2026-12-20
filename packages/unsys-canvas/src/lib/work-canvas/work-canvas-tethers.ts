/**
 * Semantic tethers: faint, non-destructive links to related marks.
 */
import { unsysCanvasElementText } from "@/lib/work-canvas/work-canvas-spatial-graph";
import { unsysCanvasMarkRect } from "@/lib/work-canvas/work-canvas-geometry";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export type UnsysCanvasTether = {
  fromId: string;
  toId: string;
  score: number;
  label: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
};

const STOP = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "for",
  "is",
  "it",
  "this",
  "that",
  "with",
  "as",
  "be",
  "by",
  "at",
  "from",
]);

function tokens(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 2 || STOP.has(raw)) continue;
    out.add(raw);
  }
  return out;
}

function center(el: UnsysCanvasElement): { x: number; y: number } | null {
  const rect = unsysCanvasMarkRect(el);
  if (!rect) return null;
  return { x: (rect.minX + rect.maxX) / 2, y: (rect.minY + rect.maxY) / 2 };
}

function jaccard(a: Set<string>, b: Set<string>): { score: number; shared: string[] } {
  const shared: string[] = [];
  for (const tok of a) if (b.has(tok)) shared.push(tok);
  const union = a.size + b.size - shared.length;
  return { score: union ? shared.length / union : 0, shared };
}

export function unsysCanvasSemanticTethers(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  originId: string | null | undefined,
  limit = 6,
): UnsysCanvasTether[] {
  const live = (elements ?? []).filter((el) => el && !el.isDeleted);
  const origin = live.find((el) => el.id === originId);
  if (!origin) return [];
  const originText = unsysCanvasElementText(origin);
  const originTok = tokens(originText);
  if (!originTok.size) return [];
  const originPt = center(origin);
  if (!originPt) return [];
  const hits: UnsysCanvasTether[] = [];
  for (const el of live) {
    if (el.id === origin.id) continue;
    const text = unsysCanvasElementText(el);
    if (!text) continue;
    const pt = center(el);
    if (!pt) continue;
    const { score, shared } = jaccard(originTok, tokens(text));
    if (score < 0.12 && shared.length < 1) continue;
    if (!shared.length) continue;
    hits.push({
      fromId: origin.id,
      toId: el.id,
      score,
      label: shared.slice(0, 3).join(" · "),
      from: originPt,
      to: pt,
    });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit);
}
