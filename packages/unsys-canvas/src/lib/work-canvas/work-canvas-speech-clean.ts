/**
 * Light cleanup of Web Speech transcripts using filler stripping,
 * stutter collapse, and board-vocabulary phonetic repair.
 */
import { unsysCanvasElementText } from "@/lib/work-canvas/work-canvas-spatial-graph";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

const FILLERS = new Set([
  "um",
  "uh",
  "er",
  "ah",
  "hmm",
  "huh",
  "like",
  "actually",
]);

const FILLER_PHRASES = ["you know", "sort of", "kind of", "i mean"];

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i += 1) {
    let prev = i;
    row[0] = i + 1;
    for (let j = 0; j < b.length; j += 1) {
      const cur = row[j + 1]!;
      const cost = a[i] === b[j] ? 0 : 1;
      row[j + 1] = Math.min(row[j + 1]! + 1, row[j]! + 1, prev + cost);
      prev = cur;
    }
  }
  return row[b.length]!;
}

function tokenizeBoardTerms(elements: readonly UnsysCanvasElement[] | null | undefined): string[] {
  const terms = new Set<string>();
  for (const el of elements ?? []) {
    if (el?.isDeleted) continue;
    const text = unsysCanvasElementText(el);
    if (!text) continue;
    for (const raw of text.split(/[^A-Za-z0-9\\_{}^]+/)) {
      const token = raw.replace(/^\\+/, "").trim();
      if (token.length >= 2) terms.add(token);
    }
  }
  return [...terms];
}

function repairToken(token: string, terms: readonly string[]): string {
  const lower = token.toLowerCase();
  if (token.length < 3 || terms.length === 0) return token;
  let best: { term: string; dist: number } | null = null;
  for (const term of terms) {
    if (Math.abs(term.length - token.length) > 2) continue;
    const dist = levenshtein(lower, term.toLowerCase());
    const budget = token.length >= 8 ? 2 : 1;
    if (dist > 0 && dist <= budget && (!best || dist < best.dist)) {
      best = { term, dist };
    }
  }
  return best ? best.term : token;
}

export function cleanUnsysCanvasDictation(
  transcript: string,
  elements?: readonly UnsysCanvasElement[] | null,
): string {
  let text = String(transcript || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  for (const phrase of FILLER_PHRASES) {
    const re = new RegExp(`\\b${phrase}\\b`, "gi");
    text = text.replace(re, " ");
  }
  const terms = tokenizeBoardTerms(elements);
  const words = text.split(" ").filter(Boolean);
  const out: string[] = [];
  for (const word of words) {
    const bare = word.replace(/^[^\w\\]+|[^\w]+$/g, "");
    if (FILLERS.has(bare.toLowerCase())) continue;
    const repaired = repairToken(bare, terms);
    const rebuilt = word.replace(bare, repaired);
    const prev = out[out.length - 1];
    if (prev && prev.toLowerCase() === rebuilt.toLowerCase()) continue;
    out.push(rebuilt);
  }
  const joined = out.join(" ").replace(/\s+/g, " ").trim();
  if (!joined) return String(transcript || "").replace(/\s+/g, " ").trim();
  return joined;
}

export function unsysCanvasBoardVocab(elements: readonly UnsysCanvasElement[] | null | undefined): string[] {
  return tokenizeBoardTerms(elements);
}
