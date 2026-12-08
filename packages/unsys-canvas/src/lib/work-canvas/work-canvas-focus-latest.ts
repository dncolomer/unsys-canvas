/**
 * View-only "focus on latest generated element". Identifies the latest AI
 * reply (turn, reply pieces, or fan-out batch) and maps opacity for a local
 * hide. Never writes the filter into saved/collab scene data — callers restore
 * opacities before persist and sync.
 */
import { UNSYS_CANVAS_CONNECT_CUSTOM_DATA_KEY } from "@/lib/work-canvas/work-canvas-connect";
import { UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY } from "@/lib/work-canvas/work-canvas-fragments";
import { UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY } from "@/lib/work-canvas/work-canvas-prompt";
import {
  UNSYS_CANVAS_CANVAS_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_COMPRESS_WORK_CUSTOM_DATA_KEY,
  type UnsysCanvasElement,
} from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_FOCUS_LATEST_COMMAND_ID = "focus-latest";
export const UNSYS_CANVAS_FOCUS_LATEST_LABEL = "Focus on latest generated element";
export const UNSYS_CANVAS_FOCUS_LATEST_TOOLTIP =
  "Hide every mark except the latest reply the model placed. Toggle off to restore the full board. This is only your view.";
export const UNSYS_CANVAS_FOCUS_LATEST_SHORTCUT = "g";
export const UNSYS_CANVAS_FOCUS_LATEST_SLASH = "focus";
export const UNSYS_CANVAS_FOCUS_LATEST_EMPTY_HINT = "Nothing generated yet.";
export const UNSYS_CANVAS_FOCUS_LATEST_CHIP_LABEL = "Showing latest only";

const FAN_MARKS = ["ileSimplify", "ileConcepts", "ilePretty"] as const;

function custom(el: UnsysCanvasElement | null | undefined): Record<string, unknown> {
  return el?.customData && typeof el.customData === "object" ? el.customData : {};
}

function turnIdOf(el: UnsysCanvasElement | null | undefined): string {
  return String(custom(el).turnId || "").trim();
}

/** True when this mark was placed by a model reply (turn, piece, prompt answer, fan). */
export function unsysCanvasElementIsGenerated(
  el: UnsysCanvasElement | null | undefined,
): boolean {
  if (!el || el.isDeleted) return false;
  const data = custom(el);
  if (data.author === "xai") return true;
  if (data[UNSYS_CANVAS_CANVAS_CUSTOM_DATA_KEY]) return true;
  if (data[UNSYS_CANVAS_PIECE_CUSTOM_DATA_KEY]) return true;
  if (data[UNSYS_CANVAS_PROMPT_CUSTOM_DATA_KEY] === "answer") return true;
  if (data[UNSYS_CANVAS_CONNECT_CUSTOM_DATA_KEY]) return true;
  if (data[UNSYS_CANVAS_COMPRESS_WORK_CUSTOM_DATA_KEY]) return true;
  if (data.ileSuggestedInsight) return true;
  for (const mark of FAN_MARKS) {
    if (data[mark]) return true;
  }
  return false;
}

function addBoundAndGroups(
  live: readonly UnsysCanvasElement[],
  seedIds: Iterable<string>,
): Set<string> {
  const byId = new Map(live.map((el) => [el.id, el]));
  const ids = new Set<string>();
  for (const id of seedIds) {
    if (byId.has(id)) ids.add(id);
  }
  let grew = true;
  while (grew) {
    grew = false;
    const groups = new Set<string>();
    for (const id of ids) {
      const el = byId.get(id);
      if (!el) continue;
      for (const groupId of Array.isArray(el.groupIds) ? el.groupIds : []) {
        if (groupId) groups.add(groupId);
      }
      const containerId = typeof el.containerId === "string" ? el.containerId : "";
      if (containerId && byId.has(containerId) && !ids.has(containerId)) {
        ids.add(containerId);
        grew = true;
      }
    }
    for (const el of live) {
      if (ids.has(el.id)) continue;
      const inGroup =
        Array.isArray(el.groupIds) && el.groupIds.some((groupId) => groups.has(groupId));
      const nested =
        typeof el.containerId === "string" && Boolean(el.containerId) && ids.has(el.containerId);
      if (inGroup || nested) {
        ids.add(el.id);
        grew = true;
      }
    }
  }
  return ids;
}

/**
 * Ids of the latest generated batch: one turn (reply pieces included), or the
 * contiguous generated tail when there is no turn id (Concepts / Pretty fan).
 */
export function unsysCanvasLatestGeneratedIds(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): string[] {
  const live = (elements ?? []).filter((el) => el && !el.isDeleted);
  let last = -1;
  for (let i = live.length - 1; i >= 0; i -= 1) {
    if (unsysCanvasElementIsGenerated(live[i])) {
      last = i;
      break;
    }
  }
  if (last < 0) return [];
  const seed = live[last]!;
  const turnId = turnIdOf(seed);
  const seedIds: string[] = [];
  if (turnId) {
    for (const el of live) {
      if (turnIdOf(el) === turnId && unsysCanvasElementIsGenerated(el)) seedIds.push(el.id);
    }
  } else {
    let start = last;
    while (start > 0 && unsysCanvasElementIsGenerated(live[start - 1])) start -= 1;
    for (let i = start; i <= last; i += 1) seedIds.push(live[i]!.id);
  }
  return [...addBoundAndGroups(live, seedIds)];
}

export function unsysCanvasFocusLatestIdSet(
  elements: readonly UnsysCanvasElement[] | null | undefined,
): Set<string> {
  return new Set(unsysCanvasLatestGeneratedIds(elements));
}

export function unsysCanvasFocusLatestSignature(ids: Iterable<string>): string {
  return [...ids].sort().join(",");
}

function opacityOf(el: UnsysCanvasElement): number {
  const n = Number(el.opacity);
  return Number.isFinite(n) ? n : 100;
}

/** Snapshot real opacities before a local hide. Skips ids already recorded. */
export function unsysCanvasCaptureFocusLatestOpacities(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  into: Map<string, number> = new Map(),
): Map<string, number> {
  for (const el of elements ?? []) {
    if (!el?.id || into.has(el.id)) continue;
    into.set(el.id, opacityOf(el));
  }
  return into;
}

/**
 * Local render mapping: non-focused live marks get opacity 0. Versions and
 * customData stay as they are.
 */
export function unsysCanvasApplyFocusLatestView(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  focusedIds: ReadonlySet<string>,
): UnsysCanvasElement[] {
  return (elements ?? []).map((el) => {
    if (!el || el.isDeleted || focusedIds.has(el.id) || opacityOf(el) === 0) return el;
    return { ...el, opacity: 0 };
  });
}

/** Strip the local hide so persist / collab keep original opacities. */
export function unsysCanvasRestoreFocusLatestView(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  opacityById: ReadonlyMap<string, number>,
): UnsysCanvasElement[] {
  return (elements ?? []).map((el) => {
    if (!el) return el;
    const original = opacityById.get(el.id);
    if (original == null || opacityOf(el) === original) return el;
    return { ...el, opacity: original };
  });
}

export function unsysCanvasFocusLatestViewNeedsApply(
  elements: readonly UnsysCanvasElement[] | null | undefined,
  focusedIds: ReadonlySet<string>,
): boolean {
  for (const el of elements ?? []) {
    if (!el || el.isDeleted || focusedIds.has(el.id)) continue;
    if (opacityOf(el) !== 0) return true;
  }
  return false;
}
