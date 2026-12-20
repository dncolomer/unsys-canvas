/**
 * One search list: registry commands, board text / reply pieces, bookmarks,
 * and Ask about the current selection.
 */
import {
  unsysCanvasCommandFuzzyScore,
  unsysCanvasCommandsFor,
  type UnsysCanvasCommandDef,
  type UnsysCanvasHostCommand,
} from "@/lib/work-canvas/work-canvas-commands";
import {
  BOARD_INSTRUCTION_NOTE_KEY,
  type UnsysCanvasElement,
} from "@/lib/work-canvas/work-canvas-scene";
import { UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY } from "@/lib/work-canvas/work-canvas-fragments";
import type { UnsysCanvasBookmark } from "@/lib/work-canvas/work-canvas-bookmarks";

export const UNSYS_CANVAS_SEARCH_SHORTCUT = "Mod+K";
export const UNSYS_CANVAS_ASK_SELECTION_ID = "ask-selection";
export const UNSYS_CANVAS_ASK_SELECTION_LABEL = "Ask about selection";
export const UNSYS_CANVAS_ASK_SELECTION_PROMPT = "What is this?";
export const UNSYS_CANVAS_ASK_SELECTION_HINT = "Ask about the current selection or Marker marks.";

export const UNSYS_CANVAS_DICTATE_PROMPT_ID = "dictate-prompt";
export const UNSYS_CANVAS_DICTATE_PROMPT_LABEL = "Dictate";

export type UnsysCanvasSearchKind = "command" | "text" | "bookmark" | "ask" | "dictate";

export type UnsysCanvasSearchEntry = {
  id: string;
  kind: UnsysCanvasSearchKind;
  label: string;
  hint?: string;
  keywords: string[];
  score: number;
  shortcut?: string | null;
  commandId?: string;
  elementIds?: string[];
  bookmarkSlot?: number;
};

function fuzzySubsequence(name: string, query: string): boolean {
  let i = 0;
  for (const ch of name) {
    if (ch === query[i]) i += 1;
    if (i >= query.length) return true;
  }
  return false;
}

export function unsysCanvasSearchScore(haystack: string, query: string): number {
  const name = haystack.toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  if (name === q) return 90;
  if (name.startsWith(q)) return 80;
  if (name.includes(q)) return 50;
  if (fuzzySubsequence(name, q)) return 20;
  return 0;
}

function bestScore(parts: string[], query: string): number {
  let best = 0;
  for (const part of parts) best = Math.max(best, unsysCanvasSearchScore(part, query));
  return best;
}

function pieceData(el: UnsysCanvasElement): { source?: string; index?: number; count?: number } | null {
  const raw = el.customData?.[UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY];
  if (!raw || typeof raw !== "object") return null;
  return raw as { source?: string; index?: number; count?: number };
}

export function unsysCanvasElementSearchText(el: UnsysCanvasElement | null | undefined): string {
  if (!el || el.isDeleted) return "";
  const piece = pieceData(el);
  if (piece && typeof piece.source === "string" && piece.source.trim()) return piece.source.trim();
  return String(el.originalText || el.text || "")
    .replace(/\s+/g, " ")
    .trim();
}

function boundCaption(
  el: UnsysCanvasElement,
  byId: Map<string, UnsysCanvasElement>,
): string {
  const bound = Array.isArray(el.boundElements) ? el.boundElements : [];
  for (const entry of bound) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as { type?: unknown; id?: unknown };
    if (rec.type && rec.type !== "text") continue;
    const id = typeof rec.id === "string" ? rec.id : "";
    const caption = id ? unsysCanvasElementSearchText(byId.get(id)) : "";
    if (caption) return caption;
  }
  if (typeof el.containerId === "string" && el.containerId) {
    return unsysCanvasElementSearchText(byId.get(el.containerId));
  }
  return "";
}

/** One search row per text, reply piece, or labeled note — not arrows or chrome. */
export function unsysCanvasBoardTextEntries(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): { id: string; elementIds: string[]; label: string; hint: string }[] {
  const live = (elements ?? []).filter((el) => el && !el.isDeleted);
  const byId = new Map(live.map((el) => [el.id, el]));
  const used = new Set<string>();
  const out: { id: string; elementIds: string[]; label: string; hint: string }[] = [];
  for (const el of live) {
    if (used.has(el.id)) continue;
    if (el.type === "arrow" || el.type === "line" || el.type === "freedraw") continue;
    const piece = pieceData(el);
    const notePart = el.customData?.[BOARD_INSTRUCTION_NOTE_KEY];
    let text = unsysCanvasElementSearchText(el);
    if (!text) text = boundCaption(el, byId);
    if (!text) continue;
    if (el.type !== "text" && !piece && notePart !== "body" && notePart !== "text") {
      if (el.type !== "rectangle" && el.type !== "diamond" && el.type !== "ellipse" && el.type !== "frame") {
        continue;
      }
    }
    const ids = [el.id];
    if (typeof el.containerId === "string" && el.containerId && byId.has(el.containerId)) {
      ids.unshift(el.containerId);
      used.add(el.containerId);
    }
    used.add(el.id);
    const index =
      piece && typeof piece.index === "number" && typeof piece.count === "number"
        ? `Piece ${piece.index + 1}/${piece.count}`
        : el.type === "text"
          ? "Text"
          : "On the board";
    out.push({
      id: `text:${el.id}`,
      elementIds: ids,
      label: text.length > 88 ? `${text.slice(0, 85)}…` : text,
      hint: index,
    });
  }
  return out;
}

export function unsysCanvasSearchEntries(input: {
  query?: string | null;
  extras?: readonly UnsysCanvasHostCommand[];
  elements?: readonly UnsysCanvasElement[] | null;
  bookmarks?: readonly UnsysCanvasBookmark[] | null;
  hasSelection?: boolean;
}): UnsysCanvasSearchEntry[] {
  const query = String(input.query || "").trim();
  const extras = input.extras ?? [];
  const commands = unsysCanvasCommandsFor(null, extras);
  const rows: UnsysCanvasSearchEntry[] = [];

  for (const command of commands) {
    const score = query ? unsysCanvasCommandFuzzyScore(command, query) : 1;
    if (score <= 0) continue;
    rows.push({
      id: `command:${command.id}`,
      kind: "command",
      label: command.label,
      hint: command.tooltip,
      keywords: [command.id, command.label, command.shortcut, command.slash ?? ""].filter(Boolean),
      score,
      shortcut: command.shortcut ? `⌥${command.shortcut.toUpperCase()}` : null,
      commandId: command.id,
    });
  }

  {
    const score = query
      ? bestScore(["ask about selection", "ask", "selection", "what is this"], query)
      : 1;
    if (score > 0) {
      rows.push({
        id: UNSYS_CANVAS_ASK_SELECTION_ID,
        kind: "ask",
        label: UNSYS_CANVAS_ASK_SELECTION_LABEL,
        hint: input.hasSelection
          ? UNSYS_CANVAS_ASK_SELECTION_HINT
          : "Ask about the board when nothing is selected.",
        keywords: ["ask", "selection", "question", "prompt"],
        score: query ? score + 5 : 1.2,
        commandId: "ask",
      });
    }
  }

  {
    const score = query ? bestScore(["dictate", "mic", "microphone", "speech", "voice"], query) : 1;
    if (score > 0) {
      rows.push({
        id: UNSYS_CANVAS_DICTATE_PROMPT_ID,
        kind: "dictate",
        label: UNSYS_CANVAS_DICTATE_PROMPT_LABEL,
        hint: "Turn auto-dictation on or off. Speech writes into the board text you are editing.",
        keywords: ["dictate", "mic", "speech"],
        score: query ? score : 1.1,
        shortcut: "⌥M",
      });
    }
  }

  for (const text of unsysCanvasBoardTextEntries(input.elements)) {
    const score = query ? bestScore([text.label, text.hint, "board", "text", "piece"], query) : 1;
    if (score <= 0) continue;
    rows.push({
      id: text.id,
      kind: "text",
      label: text.label,
      hint: text.hint,
      keywords: [text.label, text.hint, "board"],
      score,
      elementIds: text.elementIds,
    });
  }

  for (const bookmark of input.bookmarks ?? []) {
    const hay = [bookmark.name, `bookmark ${bookmark.slot}`, String(bookmark.slot)];
    const score = query ? bestScore(hay, query) : 1;
    if (score <= 0) continue;
    rows.push({
      id: `bookmark:${bookmark.id}`,
      kind: "bookmark",
      label: bookmark.name,
      hint: `Bookmark ${bookmark.slot}`,
      keywords: hay,
      score,
      shortcut: String(bookmark.slot),
      bookmarkSlot: bookmark.slot,
    });
  }

  rows.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  return rows;
}

export function unsysCanvasSearchCommandMatches(
  query: string | null | undefined,
  extras: readonly UnsysCanvasHostCommand[] = [],
): UnsysCanvasCommandDef[] {
  return unsysCanvasSearchEntries({ query, extras })
    .filter((row) => row.kind === "command" && row.commandId)
    .map((row) => unsysCanvasCommandsFor(null, extras).find((command) => command.id === row.commandId)!)
    .filter(Boolean);
}
