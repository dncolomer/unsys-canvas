/**
 * Ephemeral ghost proposals: dashed, translucent AI cards and edges that the
 * thinker can accept, dismiss, or promote by editing.
 */
import {
  unsysCanvasEmptyNearbyOrigin,
  unsysCanvasXaiNoteElements,
  settleUnsysCanvasIncoming,
} from "@/lib/work-canvas/work-canvas-place";
import {
  BOARD_INSTRUCTION_NOTE_KEY,
  convertToExcalidrawElements,
  serializeUnsysCanvasScene,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas-scene";
import { unsysCanvasMarkRect } from "@/lib/work-canvas/work-canvas-geometry";
import { stripLearnerFacingWrappers } from "@/lib/session-format-wrapper";

export const UNSYS_CANVAS_GHOST_KEY = "unsysCanvasGhost";
export const UNSYS_CANVAS_GHOST_BRANCH_KEY = "unsysCanvasGhostBranch";
export const UNSYS_CANVAS_GHOST_KIND_KEY = "unsysCanvasGhostKind";
export const UNSYS_CANVAS_PACKED_KEY = "unsysCanvasPacked";
export const UNSYS_CANVAS_CRYSTALLIZE_KEY = "unsysCanvasCrystallize";
export const UNSYS_CANVAS_GHOST_STROKE = "#38bdf8";
export const UNSYS_CANVAS_GHOST_POKE_STROKE = "#f87171";
export const UNSYS_CANVAS_GHOST_OPACITY = 52;

export function isUnsysCanvasGhostElement(el: UnsysCanvasElement | null | undefined): boolean {
  return Boolean(el?.customData?.[UNSYS_CANVAS_GHOST_KEY]);
}

export function unsysCanvasGhostGroupId(el: UnsysCanvasElement): string {
  const branch = String(el.customData?.[UNSYS_CANVAS_GHOST_BRANCH_KEY] || "").trim();
  if (branch) return branch;
  const groupId = Array.isArray(el.groupIds) ? String(el.groupIds[0] || "") : "";
  return groupId || el.id;
}

function bump(el: UnsysCanvasElement, patch: Partial<UnsysCanvasElement>): UnsysCanvasElement {
  return {
    ...el,
    ...patch,
    version: (Number(el.version) || 1) + 1,
    versionNonce: Math.floor(Math.random() * 2 ** 31),
    updated: Date.now(),
  };
}

export function styleUnsysCanvasGhostElements(
  elements: readonly UnsysCanvasElement[],
  options?: { stroke?: string; branchId?: string; kind?: string },
): UnsysCanvasElement[] {
  const stroke = options?.stroke || UNSYS_CANVAS_GHOST_STROKE;
  const branchId = options?.branchId || `ghost-${Date.now()}`;
  const kind = options?.kind || "note";
  return elements.map((el) =>
    bump(el, {
      strokeStyle: "dashed",
      opacity: UNSYS_CANVAS_GHOST_OPACITY,
      strokeColor: el.type === "text" ? el.strokeColor : stroke,
      roughness: 0,
      customData: {
        ...(el.customData ?? {}),
        [UNSYS_CANVAS_GHOST_KEY]: true,
        [UNSYS_CANVAS_GHOST_BRANCH_KEY]: branchId,
        [UNSYS_CANVAS_GHOST_KIND_KEY]: kind,
        author: "xai",
      },
    }),
  );
}

export function acceptUnsysCanvasGhosts(
  scene: UnsysCanvasScene | null | undefined,
  ids?: readonly string[] | null,
): { scene: UnsysCanvasScene; changed: boolean } {
  const current = serializeUnsysCanvasScene(scene);
  const target = new Set((ids ?? []).filter(Boolean));
  const groups = new Set<string>();
  if (target.size) {
    for (const el of current.elements) {
      if (!target.has(el.id) || !isUnsysCanvasGhostElement(el)) continue;
      groups.add(unsysCanvasGhostGroupId(el));
    }
  }
  let changed = false;
  const next = current.elements.map((el) => {
    if (!isUnsysCanvasGhostElement(el)) return el;
    if (groups.size && !groups.has(unsysCanvasGhostGroupId(el))) return el;
    const data = { ...(el.customData ?? {}) };
    delete data[UNSYS_CANVAS_GHOST_KEY];
    delete data[UNSYS_CANVAS_GHOST_KIND_KEY];
    changed = true;
    return bump(el, {
      strokeStyle: "solid",
      opacity: 100,
      customData: data,
    });
  });
  return { scene: { ...current, elements: next }, changed };
}

export function dismissUnsysCanvasGhosts(
  scene: UnsysCanvasScene | null | undefined,
  ids?: readonly string[] | null,
): { scene: UnsysCanvasScene; changed: boolean } {
  const current = serializeUnsysCanvasScene(scene);
  const target = new Set((ids ?? []).filter(Boolean));
  const groups = new Set<string>();
  if (target.size) {
    for (const el of current.elements) {
      if (!target.has(el.id) || !isUnsysCanvasGhostElement(el)) continue;
      groups.add(unsysCanvasGhostGroupId(el));
    }
  }
  const keep = current.elements.filter((el) => {
    if (!isUnsysCanvasGhostElement(el)) return true;
    if (!groups.size) return false;
    return !groups.has(unsysCanvasGhostGroupId(el));
  });
  return {
    scene: { ...current, elements: keep },
    changed: keep.length !== current.elements.length,
  };
}

function signature(el: UnsysCanvasElement): string {
  const start = (el as Record<string, unknown>).startBinding;
  const end = (el as Record<string, unknown>).endBinding;
  const startId = start && typeof start === "object" ? String((start as { elementId?: unknown }).elementId || "") : "";
  const endId = end && typeof end === "object" ? String((end as { elementId?: unknown }).elementId || "") : "";
  return [
    el.id,
    el.x,
    el.y,
    el.width,
    el.height,
    el.originalText || el.text || "",
    startId,
    endId,
    el.isDeleted ? 1 : 0,
  ].join(":");
}

/**
 * Promote a ghost group when the thinker drags, edits, or wires an arrow to it.
 */
export function promoteUnsysCanvasGhostsOnEdit(
  previous: UnsysCanvasScene | null | undefined,
  next: UnsysCanvasScene | null | undefined,
): { scene: UnsysCanvasScene; changed: boolean } {
  const prev = serializeUnsysCanvasScene(previous);
  const current = serializeUnsysCanvasScene(next);
  const prevById = new Map(prev.elements.map((el) => [el.id, el]));
  const promote = new Set<string>();
  for (const el of current.elements) {
    if (el.isDeleted) continue;
    if (isUnsysCanvasGhostElement(el)) {
      const before = prevById.get(el.id);
      if (before && signature(before) !== signature(el)) {
        promote.add(unsysCanvasGhostGroupId(el));
      }
    }
    if (el.type === "arrow" || el.type === "line") {
      const rec = el as Record<string, unknown>;
      for (const key of ["startBinding", "endBinding"] as const) {
        const value = rec[key];
        const id = value && typeof value === "object" ? String((value as { elementId?: unknown }).elementId || "") : "";
        if (!id) continue;
        const host = current.elements.find((other) => other.id === id);
        if (host && isUnsysCanvasGhostElement(host)) promote.add(unsysCanvasGhostGroupId(host));
      }
    }
  }
  if (!promote.size) return { scene: current, changed: false };
  const ids = current.elements
    .filter((el) => isUnsysCanvasGhostElement(el) && promote.has(unsysCanvasGhostGroupId(el)))
    .map((el) => el.id);
  return acceptUnsysCanvasGhosts(current, ids);
}

function splitGhostTexts(text: string, max = 3): string[] {
  const clean = stripLearnerFacingWrappers(text).trim();
  if (!clean) return [];
  const chunks = clean
    .split(/\n{2,}|(?:^|\n)\s*(?:\d+[.)]|[-*])\s+/g)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => part.length >= 2);
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const chunk of chunks) {
    const key = chunk.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(chunk);
    if (unique.length >= max) break;
  }
  if (!unique.length) unique.push(clean.slice(0, 280));
  return unique;
}

function ghostArrow(
  from: UnsysCanvasElement,
  to: UnsysCanvasElement,
  stroke: string,
  branchId: string,
): UnsysCanvasElement[] {
  const a = unsysCanvasMarkRect(from);
  const b = unsysCanvasMarkRect(to);
  if (!a || !b) return [];
  const start = { x: a.maxX, y: (a.minY + a.maxY) / 2 };
  const end = { x: b.minX, y: (b.minY + b.maxY) / 2 };
  return styleUnsysCanvasGhostElements(
    convertToExcalidrawElements([
      {
        type: "arrow",
        x: start.x,
        y: start.y,
        width: Math.max(1, Math.abs(end.x - start.x)),
        height: Math.max(1, Math.abs(end.y - start.y)),
        strokeColor: stroke,
        points: [
          [0, 0],
          [end.x - start.x, end.y - start.y],
        ],
      },
    ]),
    { stroke, branchId, kind: "edge" },
  );
}

export const UNSYS_CANVAS_FORK_PROBES = [
  "What breaks this?",
  "Next implication",
  "Bridge to another cluster",
] as const;

export function placeUnsysCanvasGhostNotes(input: {
  scene: UnsysCanvasScene | null | undefined;
  selected: readonly UnsysCanvasElement[];
  texts: readonly string[];
  labels?: readonly string[] | null;
  stroke?: string;
  kind?: string;
  branchId?: string;
}): { scene: UnsysCanvasScene; added: UnsysCanvasElement[] } {
  const current = serializeUnsysCanvasScene(input.scene);
  const texts = input.texts.map((text) => String(text || "").trim()).filter(Boolean);
  if (!texts.length) return { scene: current, added: [] };
  const branchId = input.branchId || `ghost-${Date.now()}`;
  const stroke = input.stroke || UNSYS_CANVAS_GHOST_STROKE;
  const kind = input.kind || "note";
  const anchors = input.selected.filter((el) => !el.isDeleted);
  const near = anchors.length ? anchors : current.elements.filter((el) => !el.isDeleted);
  const built: UnsysCanvasElement[] = [];
  let cursor = unsysCanvasEmptyNearbyOrigin({
    elements: current.elements,
    near,
    box: { width: 280, height: 88 },
  });
  const host =
    anchors.find((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body") ??
    anchors.find((el) => el.type === "rectangle") ??
    anchors[0] ??
    null;
  for (let i = 0; i < texts.length; i += 1) {
    const notes = unsysCanvasXaiNoteElements({
      text: texts[i]!,
      x: cursor.x,
      y: cursor.y + i * 12,
      label: input.labels?.[i] || "Ghost",
      customData: { author: "xai" },
    });
    const styled = styleUnsysCanvasGhostElements(notes.elements, { stroke, branchId, kind });
    built.push(...styled);
    const body = styled.find((el) => el.customData?.[BOARD_INSTRUCTION_NOTE_KEY] === "body");
    if (host && body) built.push(...ghostArrow(host, body, stroke, branchId));
    cursor = { x: cursor.x, y: cursor.y + notes.height + 20 };
  }
  const settled = settleUnsysCanvasIncoming(
    built,
    current.elements.filter((el) => !el.isDeleted),
  );
  return {
    scene: { ...current, elements: [...current.elements, ...settled] },
    added: settled,
  };
}

export function placeUnsysCanvasGhostTurn(input: {
  scene: UnsysCanvasScene | null | undefined;
  selected: readonly UnsysCanvasElement[];
  text: string;
  kind?: string;
  stroke?: string;
  maxNotes?: number;
  labels?: readonly string[] | null;
}): { scene: UnsysCanvasScene; added: UnsysCanvasElement[] } {
  const texts = splitGhostTexts(input.text, input.maxNotes ?? 3);
  return placeUnsysCanvasGhostNotes({
    ...input,
    texts,
    kind: input.kind || "note",
  });
}

export function placeUnsysCanvasGhostFork(
  scene: UnsysCanvasScene | null | undefined,
  selected: readonly UnsysCanvasElement[],
  texts?: readonly string[] | null,
): { scene: UnsysCanvasScene; added: UnsysCanvasElement[] } {
  const filled = (texts ?? []).map((text) => String(text || "").trim()).filter(Boolean);
  const notes =
    filled.length >= 2
      ? filled.slice(0, 3)
      : UNSYS_CANVAS_FORK_PROBES.map((label, i) => (filled[i] ? `${label}: ${filled[i]}` : label));
  return placeUnsysCanvasGhostNotes({
    scene,
    selected,
    texts: notes,
    labels: ["Fork", "Fork", "Fork"],
    kind: "fork",
    branchId: `fork-${Date.now()}`,
  });
}

export function crystallizeUnsysCanvasCluster(
  scene: UnsysCanvasScene | null | undefined,
  selected: readonly UnsysCanvasElement[],
  summary: string,
): { scene: UnsysCanvasScene; changed: boolean } {
  const current = serializeUnsysCanvasScene(scene);
  const ids = new Set(selected.map((el) => el.id).filter(Boolean));
  if (ids.size < 2) return { scene: current, changed: false };
  const text = String(summary || "").trim();
  if (!text) return { scene: current, changed: false };
  const packId = `pack-${Date.now()}`;
  const origin = unsysCanvasEmptyNearbyOrigin({
    elements: current.elements,
    near: selected,
    box: { width: 280, height: 96 },
  });
  const card = unsysCanvasXaiNoteElements({
    text,
    x: origin.x,
    y: origin.y,
    label: "Anchor",
    customData: {
      author: "xai",
      [UNSYS_CANVAS_CRYSTALLIZE_KEY]: packId,
      packedIds: [...ids],
    },
  });
  const hidden = current.elements.map((el) => {
    if (!ids.has(el.id)) return el;
    return bump(el, {
      opacity: 0,
      locked: true,
      customData: { ...(el.customData ?? {}), [UNSYS_CANVAS_PACKED_KEY]: packId },
    });
  });
  const settled = settleUnsysCanvasIncoming(
    card.elements,
    hidden.filter((el) => !el.isDeleted && el.opacity !== 0),
  );
  return { scene: { ...current, elements: [...hidden, ...settled] }, changed: true };
}

export function unpackUnsysCanvasCrystallize(
  scene: UnsysCanvasScene | null | undefined,
  selected: readonly UnsysCanvasElement[],
): { scene: UnsysCanvasScene; changed: boolean; needsModel: boolean } {
  const current = serializeUnsysCanvasScene(scene);
  const host = selected.find((el) => el.customData?.[UNSYS_CANVAS_CRYSTALLIZE_KEY]) ?? selected[0];
  const packId = String(host?.customData?.[UNSYS_CANVAS_CRYSTALLIZE_KEY] || "").trim();
  if (!packId) return { scene: current, changed: false, needsModel: selected.length > 0 };
  const drop = new Set<string>();
  for (const el of current.elements) {
    if (String(el.customData?.[UNSYS_CANVAS_CRYSTALLIZE_KEY] || "") === packId) {
      const groupId = Array.isArray(el.groupIds) ? String(el.groupIds[0] || "") : "";
      if (groupId) {
        for (const other of current.elements) {
          if ((other.groupIds ?? []).includes(groupId)) drop.add(other.id);
        }
      }
      drop.add(el.id);
    }
  }
  const next = current.elements
    .filter((el) => !drop.has(el.id))
    .map((el) => {
      if (String(el.customData?.[UNSYS_CANVAS_PACKED_KEY] || "") !== packId) return el;
      const data = { ...(el.customData ?? {}) };
      delete data[UNSYS_CANVAS_PACKED_KEY];
      return bump(el, { opacity: 100, locked: false, customData: data });
    });
  return { scene: { ...current, elements: next }, changed: true, needsModel: false };
}
