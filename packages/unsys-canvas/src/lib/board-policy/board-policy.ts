import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_OWNER_TEAM_KEY = "owner_team";
export const UNSYS_CANVAS_LAST_EDITED_BY_KEY = "last_edited_by";
export const UNSYS_CANVAS_NOT_OWNER = "NOT_OWNER";

export type UnsysCanvasBoardEditPolicy = "open" | "team_locked";

export type UnsysCanvasBoardWriteRejection = {
  code: typeof UNSYS_CANVAS_NOT_OWNER;
  elementIds: string[];
};

function customData(el: UnsysCanvasElement | undefined): Record<string, unknown> {
  const raw = el?.customData;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return { ...raw };
  return {};
}

export function unsysCanvasOwnerTeam(el: UnsysCanvasElement | undefined): string | null {
  const value = customData(el)[UNSYS_CANVAS_OWNER_TEAM_KEY];
  return typeof value === "string" && value.trim() ? value : null;
}

export function isUnsysCanvasTeamLockedEdit(input: {
  element: UnsysCanvasElement | undefined;
  teamId?: string | null;
  policy?: UnsysCanvasBoardEditPolicy | null;
}): boolean {
  if ((input.policy ?? "open") !== "team_locked") return false;
  const owner = unsysCanvasOwnerTeam(input.element);
  if (!owner) return false;
  const teamId = String(input.teamId || "").trim();
  return !teamId || owner !== teamId;
}

function withStamp(
  el: UnsysCanvasElement,
  stamp: Record<string, unknown>,
): UnsysCanvasElement {
  return {
    ...el,
    customData: {
      ...customData(el),
      ...stamp,
    },
  };
}

function sameIdentity(a: UnsysCanvasElement, b: UnsysCanvasElement): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height &&
    a.angle === b.angle &&
    a.isDeleted === b.isDeleted &&
    a.text === b.text &&
    a.version === b.version
  );
}

export function applyUnsysCanvasBoardWrites(input: {
  previous: readonly UnsysCanvasElement[];
  next: readonly UnsysCanvasElement[];
  teamId?: string | null;
  policy?: UnsysCanvasBoardEditPolicy | null;
}): {
  elements: UnsysCanvasElement[];
  rejectedIds: string[];
  stamped: boolean;
  rejection: UnsysCanvasBoardWriteRejection | null;
} {
  const teamId = String(input.teamId || "").trim();
  const policy = input.policy ?? "open";
  const prev = new Map(input.previous.map((el) => [el.id, el]));
  const seen = new Set<string>();
  const rejectedIds: string[] = [];
  const elements: UnsysCanvasElement[] = [];
  let stamped = false;

  for (const el of input.next) {
    seen.add(el.id);
    const before = prev.get(el.id);
    const isNew = !before;
    const changed = isNew || !sameIdentity(before, el);

    if (!changed) {
      elements.push(el);
      continue;
    }

    const lockedSource = before ?? el;
    if (isUnsysCanvasTeamLockedEdit({ element: lockedSource, teamId, policy })) {
      rejectedIds.push(el.id);
      if (before) elements.push(before);
      continue;
    }

    if (!teamId) {
      elements.push(el);
      continue;
    }

    if (isNew) {
      stamped = true;
      elements.push(
        withStamp(el, {
          [UNSYS_CANVAS_OWNER_TEAM_KEY]: teamId,
          [UNSYS_CANVAS_LAST_EDITED_BY_KEY]: teamId,
        }),
      );
      continue;
    }

    stamped = true;
    elements.push(withStamp(el, { [UNSYS_CANVAS_LAST_EDITED_BY_KEY]: teamId }));
  }

  for (const [id, el] of prev) {
    if (seen.has(id)) continue;
    if (isUnsysCanvasTeamLockedEdit({ element: el, teamId, policy })) {
      rejectedIds.push(id);
      elements.push(el);
    }
  }

  return {
    elements,
    rejectedIds,
    stamped,
    rejection: rejectedIds.length
      ? { code: UNSYS_CANVAS_NOT_OWNER, elementIds: rejectedIds }
      : null,
  };
}
